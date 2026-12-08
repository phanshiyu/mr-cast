//! Picking the next speech token, as Resemble's `tts_turbo.py` does.
//!
//! A repetition penalty on every token said so far, then a temperature, then the top-k tokens, then the smallest set of
//! them whose chance adds up to top-p. The draw comes from a `SplitMix64` generator seeded from the sentence, so on one
//! machine a sentence is said the same way each time.

/// The settings of the sampler, from `shared/chatterbox.json`.
#[derive(Debug, Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    /// Divides a positive logit of a token already said, and multiplies a negative one.
    pub repetition_penalty: f32,
    /// Divides every logit before the chances are taken.
    pub temperature: f32,
    /// How many of the likeliest tokens stay in the draw.
    pub top_k: usize,
    /// The share of the chance the tokens left in the draw add up to.
    pub top_p: f32,
}

/// `SplitMix64` (Steele, Lea and Flood): small, fast, and the same on every platform and Rust version.
#[derive(Debug, Clone)]
pub struct Rng(u64);

impl Rng {
    /// A generator seeded from FNV-1a of `text` and the take number, so a second take of a sentence draws differently.
    #[must_use]
    pub fn for_take(text: &str, take: u32) -> Self {
        let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
        for byte in text.bytes() {
            hash = (hash ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3);
        }
        Self(hash ^ u64::from(take))
    }

    const fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    /// A uniform draw in [0, 1), from the top 53 bits.
    #[expect(clippy::cast_precision_loss, reason = "53 bits fit an f64's mantissa exactly")]
    fn unit(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1u64 << 53) as f64
    }
}

/// The next token's index in `logits`, given the tokens said so far.
///
/// # Panics
///
/// Never: an empty `logits` returns 0.
#[must_use]
pub fn next_token(logits: &[f32], said: &[usize], settings: &Settings, rng: &mut Rng) -> usize {
    if logits.is_empty() {
        return 0;
    }
    let mut scores: Vec<f64> = logits.iter().map(|&x| f64::from(x)).collect();
    let penalty = f64::from(settings.repetition_penalty);
    let mut seen = vec![false; scores.len()];
    for &token in said {
        if let Some(score) = scores.get_mut(token)
            && !std::mem::replace(&mut seen[token], true)
        {
            *score = if *score < 0.0 { *score * penalty } else { *score / penalty };
        }
    }
    let temperature = f64::from(settings.temperature).max(f64::MIN_POSITIVE);
    let mut order: Vec<usize> = (0..scores.len()).collect();
    // Highest first; ties keep the lower index first, so the order is the same everywhere.
    order.sort_by(|&a, &b| scores[b].total_cmp(&scores[a]).then(a.cmp(&b)));
    order.truncate(settings.top_k.clamp(1, scores.len()));
    let top = scores[order[0]] / temperature;
    let mut chances: Vec<f64> = order.iter().map(|&i| (scores[i] / temperature - top).exp()).collect();
    let total: f64 = chances.iter().sum();
    let mut kept = 0;
    let mut running = 0.0;
    for chance in &mut chances {
        *chance /= total;
        running += *chance;
        kept += 1;
        if running >= f64::from(settings.top_p) {
            break;
        }
    }
    let draw = rng.unit() * chances[..kept].iter().sum::<f64>();
    let mut running = 0.0;
    for (&token, &chance) in order.iter().zip(&chances[..kept]) {
        running += chance;
        if draw < running {
            return token;
        }
    }
    order[kept - 1]
}

#[cfg(test)]
mod tests {
    use super::*;

    const SETTINGS: Settings = Settings { repetition_penalty: 1.2, temperature: 0.8, top_k: 1000, top_p: 0.95 };

    #[test]
    fn splitmix_matches_its_published_sequence() {
        // The first outputs of SplitMix64 seeded with 0, as in Vigna's reference implementation.
        let mut rng = Rng(0);
        assert_eq!(rng.next_u64(), 0xe220_a839_7b1d_cdaf);
        assert_eq!(rng.next_u64(), 0x6e78_9e6a_a1b9_65f4);
    }

    #[test]
    fn a_sentence_and_a_take_always_draw_the_same() {
        let logits: Vec<f32> = (0..50u8).map(|i| f32::from(i % 7) * 0.3).collect();
        let draw = |take| next_token(&logits, &[], &SETTINGS, &mut Rng::for_take("Hello there.", take));
        assert_eq!(draw(0), draw(0));
        let takes: Vec<usize> = (0..20).map(draw).collect();
        assert!(takes.iter().any(|&t| t != takes[0]), "another take draws differently: {takes:?}");
    }

    #[test]
    fn one_sure_token_is_always_picked() {
        let mut logits = vec![0.0; 100];
        logits[42] = 50.0;
        for take in 0..20 {
            assert_eq!(next_token(&logits, &[], &SETTINGS, &mut Rng::for_take("x", take)), 42);
        }
    }

    #[test]
    fn top_k_of_one_is_greedy() {
        let logits = [0.1, 2.0, 1.9, -3.0];
        let greedy = Settings { top_k: 1, ..SETTINGS };
        assert_eq!(next_token(&logits, &[], &greedy, &mut Rng::for_take("y", 0)), 1);
    }

    #[test]
    fn a_token_said_before_is_penalised_once() {
        // 2.0 / 1.2 falls below 1.9, so the greedy pick moves to token 2; saying token 1 twice does not penalise twice.
        let logits = [0.1, 2.0, 1.9, -3.0];
        let greedy = Settings { top_k: 1, ..SETTINGS };
        assert_eq!(next_token(&logits, &[1, 1], &greedy, &mut Rng::for_take("z", 0)), 2);
        // A negative score is made more negative, never less.
        let negative = [-1.0, -1.1];
        assert_eq!(next_token(&negative, &[0], &greedy, &mut Rng::for_take("z", 0)), 1);
    }

    #[test]
    fn top_p_leaves_out_the_tail() {
        // Token 0 holds almost all the chance, so top-p 0.95 keeps it alone.
        let logits = [10.0, 0.0, 0.0, 0.0];
        for take in 0..50 {
            assert_eq!(next_token(&logits, &[], &SETTINGS, &mut Rng::for_take("w", take)), 0);
        }
    }

    #[test]
    fn empty_logits_do_not_panic() {
        assert_eq!(next_token(&[], &[], &SETTINGS, &mut Rng::for_take("", 0)), 0);
    }
}
