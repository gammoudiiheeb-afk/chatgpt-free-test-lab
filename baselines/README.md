# Preserved upgrade fixtures

These archives are immutable inputs to regression tests, outside the active
`plugin/` source and outside its release package. They are never loaded as a
second active plugin or copied into the generated `.plugin`.

| Archive | Role | SHA-256 |
| --- | --- | --- |
| `aitrends-2d-studio-native-v0.4.0-mission002.plugin` | User-approved Mission 002 | `811062729c22d94e070dc5ccce7e01f9acb5d451aea1bd19d2e5ced512087897` |
| `aitrends-2d-studio-native-v0.4.1-mission003.plugin` | Earlier Mission 003 candidate | `d1a40c7e8dc87667bc5e32d581801b52aed43ca0122bc42a7cb5026af8f9b45b` |

The older v0.3.8 original remains preserved in the repository's existing
`assets/aitrends_v038_native_strength_workspace.zip`. New development uses only
`plugin/`. GitHub Actions checks baseline hashes before and after acceptance.
