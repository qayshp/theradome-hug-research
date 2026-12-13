# LH40 firmware symbols

[Open the portable JSON index](index.json) · [Stock program notes](program.json) · [Memory notes](memory.json) · [Volume overlay notes](volume.json) · [Next work](../../docs/backlog.md#5-firmware-understanding)

The index lets you ask what a name or byte address means, where it came from and which direct branches refer to it. It covers the application archived with HUG and the volume overlay. The bootloader is outside the archive. The files contain addresses and descriptions only, without any owner's device contents or treatment data.

## Look up a symbol

From the repository root with Python 3.10 or newer, run any of these commands. Reading the checked-in JSON requires no assembler, serial connection or HUG installation.

```sh
python -B -m model.tools.symbols stats
python -B -m model.tools.symbols find selected_volume
python -B -m model.tools.symbols find 0x74EC
python -B -m model.tools.symbols find 0x0C0 --space eeprom
python -B -m model.tools.symbols find play_clip --image volume
```

A name matches part of a symbol, alias, original assembly label or overlay constant, ignoring case. A hexadecimal query matches an exact program entry or any byte within a recorded memory range. Results are a JSON array. An empty array exits with status 1. Use `--space program`, `ram`, `sfr` or `eeprom` to narrow the result.

| Example | Interpretation |
|---|---|
| `0x74EC` | In [stock code](../rebuild.asm#L10286-L10289) this is the Loud branch of the [selector at 0x7502](../rebuild.asm#L10302-L10310). The [overlay](../volume-settings.asm#L86-L104) replaces it with a conversion routine for every selection. |
| `selected_volume` | Alias of RAM `volume_index` at `0x044`. A separate byte at `0x2B9` holds the live shift count. |
| `0x0C0` | In RAM this is a helper argument. In EEPROM it is one preference byte in the modified build. The assembler constant `preference_word` is a **word index** of `0x60`. The index reports the corresponding **byte address** of `0x0C0`. |
| `eecon1_access` | The overlay uses the short operand `0x7F`. The SFR record uses its full address `0xF7F`. |
| `0x860A` | A preserved literal region. Its function remains unresolved. |

### Volume values

Larger shift counts attenuate the decoded sample more. The index, the shift count and the saved EEPROM code have different meanings. [Sample processing](../volume.md#selection-and-playback) · [Preference encoding](../volume-settings.asm#L185-L192)

| Selection | Index | Right shifts | Saved code on the volume build |
|---|---:|---:|---|
| Loud | 0 | 0 | `0xC3` |
| Medium | 1 | 1 | `0xC6` |
| Soft | 2 | 3 | `0xC9` |
| Silent | 3 | 14 | `0xCC` |

## Scope of this snapshot

| Coverage | Records |
|---|---:|
| Stock program locations | 1,860 |
| Overlay program locations | 60 |
| RAM | 64 |
| Special-function registers (SFR) | 48 |
| EEPROM fields or ranges | 35 |
| **Total** | **2,067** |

The stock entries include every one of the 1,833 assembly labels. The 200 researched locations include all 92 annotated labels and 27 additional locations without labels. The remaining 1,660 stock entries preserve their generated labels with unknown meaning. A label can be a branch target in the middle of a routine. Counts of labels do not measure function coverage.

Overlay locations cover 21 labels, 30 patch sites and 10 imported stock destinations. One label is itself a patch site. All 21 overlay constants are linked to their resolved locations. There are 4,459 direct branch and call references across both listings. Indirect transfers, fall-through edges, register reads and register writes still need control-flow and data-flow analysis.

## JSON format

The [generator](../tools/symbols.py) writes `index.json` deterministically. Read it as UTF-8. The top-level fields are `schema_version`, `hex_sha256`, `volume_levels`, `level_evidence` and `symbols`. The digests identify the exact Intel HEX files including record formatting. A spoken revision alone cannot identify the overlay.

- **Identity.** Use `image`, `space` and `address` together. Resolve image names through `hex_sha256`. Addresses are hexadecimal strings in bytes. Where present, `size` is a memory range in bytes. `hook_bytes` describes the size of a patch site. Neither field describes the length of a function.
- **Views.** `stock` covers the archived assembly. `volume` covers the overlay, its imported destinations and its added preference byte. Shared memory records use `both`. The volume filter selects overlay evidence and shared memory. It omits unchanged stock-only locations. Query without a filter to compare both sources. A RAM location can have different uses in different routines.
- **Names.** `name` is the catalogue key within a space and image. Optional `label` preserves assembly spelling. Optional `aliases` record alternate names. `overlay_equ` contains the original constant name, encoded value and declaration. The resolved byte address is always in `address`.
- **Evidence.** `source` points to the instruction or literal. Research records add a `description` and `evidence` containing repository-relative line references. `observed` marks behavior supported directly by the cited code or a measurement. `inferred` marks an interpretation. `unknown` preserves a location without assigning an established purpose. A register name does not confirm the physical chip model.
- **References.** An `incoming` item such as `bz@0x7504` identifies a direct branch by mnemonic and origin byte address in the corresponding assembly source. Overlay references cover only overlay instructions. Absence of an edge does not establish that a location is unused.

## Extend and verify

1. Edit [program.json](program.json), [memory.json](memory.json) or [volume.json](volume.json). Keep names stable and add aliases if useful. For stock program entries the first evidence link must start on the actual instruction or literal line at the specified address. Include the reason for any inferred meaning. Preserve the original assembly label.
2. Regenerate the index with Python and gputils in Linux or WSL. The tested assembler is gpasm 1.4.0. The listing parser reads actual byte addresses from the assembler. It checks stock address comments and the exact stock bytes, then builds the overlay in a temporary directory and checks its declared edit locations.
3. Inspect the diff. For an annotation-only change both image hashes must stay identical. A new firmware version requires reviewing the changed hash, hooks, coverage and [release identity test](../../tests/test_firmware_symbols.py). Record new hardware evidence separately.

```sh
python3 -B -m model.tools.symbols build
python3 -B -m model.tools.symbols check
python3 -B -m unittest discover -s tests -p 'test_firmware_*.py'
python3 -B tools/check_doc_links.py
```

`build` writes only the generated index inside the checkout. `check` reassembles both sources and fails on a stale index. The [firmware workflow](../../.github/workflows/firmware.yml) runs it before release packaging. The separate [stock disassembly generator](../rebuild.md#provenance-and-regeneration) is unnecessary for ordinary catalogue edits.

Source references point into this checkout. If a cited file changes line numbers, review the affected links. Range checks cannot establish the meaning of a citation. Stock program links receive the additional assembler address check. See the [readable firmware proposal](../../docs/roadmap.md#readable-firmware-proposal) for the next stage.
