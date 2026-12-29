mod schema;
mod security;
mod unicode;

#[cfg(target_arch = "wasm32")]
mod wasm;

pub use schema::{EngineError, ErrorCode, Form};
pub use security::{case_fold, skeleton, SECURITY_UNICODE_VERSION, UTS39_REVISION};
pub use unicode::{normalize, unicode_version, MAX_TEXT_BYTES};
