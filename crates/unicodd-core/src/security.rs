use icu_normalizer::DecomposingNormalizer;

use crate::unicode::{collect, text_limit};
use crate::{EngineError, MAX_TEXT_BYTES};

mod data {
    include!(concat!(env!("OUT_DIR"), "/unicode_security.rs"));
}

pub const SECURITY_UNICODE_VERSION: &str = "15.1.0";
pub const UTS39_REVISION: u32 = 28;

fn mapped(scalar: char, table: &[(char, &'static str)]) -> impl Iterator<Item = char> {
    let (sequence, unchanged) = match table.binary_search_by_key(&scalar, |entry| entry.0) {
        Ok(index) => (table[index].1, None),
        Err(_) => ("", Some(scalar)),
    };
    sequence.chars().chain(unchanged)
}

pub fn case_fold(text: &str) -> Result<String, EngineError> {
    if text.len() > MAX_TEXT_BYTES {
        return Err(text_limit());
    }
    collect(
        text.chars()
            .flat_map(|scalar| mapped(scalar, data::CASE_FOLD)),
    )
}

fn default_ignorable(scalar: char) -> bool {
    let point = u32::from(scalar);
    let index = data::IGNORABLE.partition_point(|&(_, last)| last < point);
    data::IGNORABLE
        .get(index)
        .is_some_and(|&(first, _)| first <= point)
}

/// UTS #39 revision 28 §4 logical-order skeleton, using Unicode 15.1 throughout.
pub fn skeleton(text: &str) -> Result<String, EngineError> {
    if text.len() > MAX_TEXT_BYTES {
        return Err(text_limit());
    }
    let nfd = DecomposingNormalizer::new_nfd();
    let prototypes = nfd
        .normalize_iter(text.chars())
        .filter(|&scalar| !default_ignorable(scalar))
        .flat_map(|scalar| mapped(scalar, data::CONFUSABLES));
    collect(nfd.normalize_iter(prototypes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn property_ranges_are_nonoverlapping() {
        assert!(data::IGNORABLE.windows(2).all(|pair| pair[0].1 < pair[1].0));
    }
}
