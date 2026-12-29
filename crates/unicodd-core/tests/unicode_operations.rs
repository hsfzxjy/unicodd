use unicodd_core::{case_fold, normalize, skeleton, ErrorCode, Form, MAX_TEXT_BYTES};

#[test]
fn shared_unicode_vectors() {
    let cases: Vec<serde_json::Value> = serde_json::from_str(include_str!(
        "../../../tests/fixtures/unicode-operations.json"
    ))
    .unwrap();
    for case in cases {
        let text = case["text"].as_str().unwrap();
        let actual = match case["op"].as_str().unwrap() {
            "caseFold" => case_fold(text),
            "skeleton" => skeleton(text),
            op => panic!("Unexpected operation: {op}"),
        }
        .unwrap();
        assert_eq!(actual, case["expected"].as_str().unwrap());
    }
}

#[test]
fn normalization_and_size_limits() {
    assert_eq!(normalize("e\u{301}", Form::NFC).unwrap(), "\u{e9}");
    assert_eq!(normalize("\u{e9}", Form::NFD).unwrap(), "e\u{301}");
    assert_eq!(normalize("\u{2163}", Form::NFKC).unwrap(), "IV");
    assert_eq!(normalize("\u{2163}", Form::NFKD).unwrap(), "IV");
    let text = "a".repeat(MAX_TEXT_BYTES + 1);
    assert_eq!(
        normalize(&text, Form::NFC).unwrap_err().code,
        ErrorCode::ResourceLimit
    );
    assert_eq!(case_fold(&text).unwrap_err().code, ErrorCode::ResourceLimit);
    assert_eq!(skeleton(&text).unwrap_err().code, ErrorCode::ResourceLimit);
}
