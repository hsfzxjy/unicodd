# Unicode security data

The build reads the official Unicode 15.1.0 data below and writes sorted Rust tables to Cargo's output directory. It never fetches data during a build. Retain the upstream bytes when refreshing these files. Run the native and WASM tests before shipping any version change.

| Vendored file               | Unicode source                                                                    | SHA-256                                                            |
| --------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `confusables.txt`           | [UTS #39 15.1.0](https://www.unicode.org/Public/security/15.1.0/confusables.txt)  | `8289f833e4cf78fde56b2080dc0e42934ef5182c9c3f4dd1fbdf2bced69fd5ed` |
| `CaseFolding.txt`           | [UCD 15.1.0](https://www.unicode.org/Public/15.1.0/ucd/CaseFolding.txt)           | `4e55acfdc32825a22e87670e9056a3bf94ad7c5400065778e9e10f8314372bcf` |
| `DerivedCoreProperties.txt` | [UCD 15.1.0](https://www.unicode.org/Public/15.1.0/ucd/DerivedCoreProperties.txt) | `f55d0db69123431a7317868725b1fcbf1eab6b265d756d1bd7f0f6d9f9ee108b` |

## Algorithms

- `caseFold` uses the default full mapping from `CaseFolding.txt`. It uses the C and F rows and leaves unmapped code points unchanged. This operation is locale independent and preserves the mapped sequence without normalizing it.
- `skeleton` implements the logical-order definition in [UTS #39 revision 28, section 4](https://www.unicode.org/reports/tr39/tr39-28.html#Confusable_Detection). It applies NFD, drops scalars with `Default_Ignorable_Code_Point`, applies the MA prototypes once, and reapplies NFD. That revision defines the directional `bidiSkeleton` separately. Directional skeletons are not used in Crossing.
- The skeleton's NFD passes use `icu_normalizer` 1.5.0 with the locked 1.5.1 compiled data from ICU 75. The general-purpose normalization operation keeps its separately versioned `unicode-normalization` data.

Unicode data terms ship with the built game. [Unicode license notices](../../../public/UNICODE-LICENSE.txt)
