use serde::Deserialize;

use super::{comparison, segments, vowel, Boundary, Profile, OFFICIAL};
use crate::{
    dossier::{Dataset, VERSION},
    unicode_identifiers::{category, CATEGORY_MODERN},
    EngineError, ErrorCode,
};

const MARKS: [(&str, char); 3] = [("0027", '\''), ("2019", '’'), ("02BC", 'ʼ')];

#[derive(Clone, Copy, PartialEq, Eq)]
enum Following {
    Vowel,
    Letter,
    Any,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) struct Amendment {
    marks: u8,
    following: Following,
}

pub(super) const APPROVED: Amendment = Amendment {
    marks: 0b011,
    following: Following::Vowel,
};

impl Amendment {
    pub(super) fn cuts(self, mark: char, next: char) -> bool {
        MARKS
            .iter()
            .enumerate()
            .any(|(index, &(_, scalar))| scalar == mark && self.marks & (1 << index) != 0)
            && match self.following {
                Following::Vowel => vowel(next),
                Following::Letter => category(CATEGORY_MODERN, next).starts_with('L'),
                Following::Any => true,
            }
    }
}

pub(super) fn recipe(value: &str) -> Option<(Profile, String)> {
    let mut terms = value.split('/');
    let (boundary, form, casing) = (terms.next()?, terms.next()?, terms.next()?);
    if terms.next().is_some() || form == "skeleton" {
        return None;
    }
    let compare = comparison(form, casing)?;
    let (boundary, canonical) = match boundary {
        "uax" | "default" => (Boundary::Default, boundary.to_owned()),
        "ascii" => (Boundary::Ascii, boundary.to_owned()),
        "substring" => (Boundary::Substring, boundary.to_owned()),
        _ => {
            let (marks, test) = boundary.strip_prefix("uax+")?.split_once('.')?;
            let following = match test {
                "vowel" => Following::Vowel,
                "letter" => Following::Letter,
                "any" => Following::Any,
                _ => return None,
            };
            let mut mask = 0;
            for mark in marks.split(',') {
                let index = MARKS
                    .iter()
                    .position(|&(hex, _)| hex.eq_ignore_ascii_case(mark))?;
                let bit = 1 << index;
                if mask & bit != 0 {
                    return None;
                }
                mask |= bit;
            }
            let marks = MARKS
                .iter()
                .enumerate()
                .filter(|(index, _)| mask & (1 << index) != 0)
                .map(|(_, &(hex, _))| hex)
                .collect::<Vec<_>>()
                .join(",");
            (
                Boundary::Amended(Amendment {
                    marks: mask,
                    following,
                }),
                format!("uax+{marks}.{test}"),
            )
        }
    };
    Some((
        Profile {
            boundary,
            index: compare,
            query: compare,
        },
        format!("{canonical}/{form}/{casing}"),
    ))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::dossier) struct RuleExercise {
    version: u32,
    cards: Vec<Card>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Card {
    pub(super) id: String,
    pub(super) body: String,
    pub(super) segments: Vec<String>,
}

impl Card {
    fn observed(&self, boundary: Boundary) -> Vec<&str> {
        segments(&self.body, boundary)
            .into_iter()
            .map(|range| &self.body[range])
            .collect()
    }
}

impl RuleExercise {
    pub(in crate::dossier) fn validate(&self, dataset: &Dataset) -> Result<(), EngineError> {
        if self.version != VERSION
            || dataset.approved_fields != ["title", "body"]
            || dataset.query != "été"
            || self.cards.len() != 11
            || !self.cards.iter().enumerate().all(|(index, card)| {
                card.id == format!("QC-{:02}", index + 1)
                    && !card.body.is_empty()
                    && card.body.len() <= 128
                    && !dataset.records.iter().any(|record| record.id == card.id)
                    && card.observed(OFFICIAL.boundary) == card.segments
            })
        {
            return Err(EngineError::new(
                ErrorCode::InvalidProgram,
                "Invalid client word cards, field scope, or approved catalog term.",
            ));
        }
        Ok(())
    }

    pub(super) fn card(&self, id: &str) -> Option<&Card> {
        self.cards.iter().find(|card| card.id == id)
    }

    pub(super) fn first_disagreement(&self, boundary: Boundary) -> Option<String> {
        if matches!(boundary, Boundary::Ascii | Boundary::Substring) {
            return None;
        }
        self.cards.iter().find_map(|card| {
            let actual = card.observed(boundary);
            (actual != card.segments).then(|| {
                format!(
                    "{} separates {}. This rule returned {}.",
                    card.id,
                    card.segments.join(" / "),
                    actual.join(" / ")
                )
            })
        })
    }
}
