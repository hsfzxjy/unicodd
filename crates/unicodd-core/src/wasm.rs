use serde::Serialize;
use wasm_bindgen::prelude::*;

use crate::{EngineError, ErrorCode, Form};

#[derive(Serialize)]
#[serde(untagged)]
enum Response<T> {
    Success { ok: bool, value: T },
    Failure { ok: bool, error: EngineError },
}

fn respond<T: Serialize>(result: Result<T, EngineError>) -> String {
    let response = match result {
        Ok(value) => Response::Success { ok: true, value },
        Err(error) => Response::Failure { ok: false, error },
    };
    serde_json::to_string(&response).unwrap_or_else(|_| {
        r#"{"ok":false,"error":{"code":"evaluation_failure","message":"Could not serialize the result."}}"#.into()
    })
}

fn transform_text(text: &[u8], transform: fn(&str) -> Result<String, EngineError>) -> String {
    respond(
        std::str::from_utf8(text)
            .map_err(|_| {
                EngineError::new(ErrorCode::InvalidInput, "Text must be valid UTF-8.").at("text")
            })
            .and_then(|text| transform(text).map_err(|error| error.at("text"))),
    )
}

#[wasm_bindgen]
pub fn case_fold_text(text: &[u8]) -> String {
    transform_text(text, crate::case_fold)
}

#[wasm_bindgen]
pub fn skeleton_text(text: &[u8]) -> String {
    transform_text(text, crate::skeleton)
}

#[wasm_bindgen]
pub fn normalize_text(text: &[u8], form: &str) -> String {
    let form = match form {
        "NFC" => Form::NFC,
        "NFD" => Form::NFD,
        "NFKC" => Form::NFKC,
        "NFKD" => Form::NFKD,
        _ => {
            return respond::<()>(Err(EngineError::new(
                ErrorCode::InvalidInput,
                "Unknown normalization form.",
            )
            .at("form")))
        }
    };
    if text.len() > crate::MAX_TEXT_BYTES {
        return respond::<()>(Err(crate::unicode::text_limit().at("text")));
    }
    respond(
        std::str::from_utf8(text)
            .map_err(|_| {
                EngineError::new(ErrorCode::InvalidInput, "Text must be valid UTF-8.").at("text")
            })
            .and_then(|text| crate::normalize(text, form).map_err(|error| error.at("text"))),
    )
}
