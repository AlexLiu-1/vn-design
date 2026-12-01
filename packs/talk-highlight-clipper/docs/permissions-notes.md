# Permission prompts: why they repeat and how to avoid them

Agent hosts ask the user to approve tool calls that are not covered by a saved rule. This pack is designed so a normal run needs few or no clicks. Evidence below is from two earlier real runs [tested: counted from session logs]; the causes are [inferred].

## Evidence summary
| Run | Tool calls | Auto-allowed | "Allow once" | "Always allow" | Denied |
|---|---|---|---|---|---|
| Interview run (start to two drafts built) | 61 | 48 (46 of them VN tools) | 10 | 3 | 0 |
| VN-first rework run | 58 | 46 listed (VN 13, Edit 27, Write 3, Read 3); the rest not itemised | 2 (both Bash) | not recorded | not recorded |

All 13 clicks in the first run were Bash, about 6 minutes of waiting in total (one wait of 256.7 s).

## Why Bash prompts repeat
1. "Always allow" often stores the exact command text, not a pattern: any changed argument misses the rule.
2. Compound commands (`VAR=... && ...`) and heredoc inline Python are not matched by simple rules.
3. Paths outside the session's working directory prompt again.
4. Editing files through shell/Python instead of the Edit/Write tools.

## How to avoid prompts
- Use single-script commands in one fixed form: `python3 -I scripts/<name>.py ...` (on Windows `py -3 -I scripts/<name>.py`, [untested]). No `&&`, no heredocs, no inline Python.
- Prefer the entry scripts that bundle several steps into one call.
- Create and edit files with the Edit/Write tools, not the shell (Write creates missing folders; it also creates the run folder via `run.json`).
- Prefer VN tools over Bash: `inspect_media` instead of ffprobe, `analyze_audio` for silence and loudness, `transcribe_media` for text. No ffmpeg is needed anywhere.
- Add the VN workspace folder as a session working directory, and approve a pattern rule for the pack's scripts once, rather than whole commands.
- Approve each VN tool once per session; VN is addressed by its service prefix (`mcp__VN__<tool>`), so if the service is renamed, saved rules stop matching and each tool prompts again.

## VN tools: what is safe to pre-approve
| Class | Tools |
|---|---|
| Free, read-only or non-destructive (fine to pre-approve) | `get_workspace`, `get_guide`, `inspect_media`, `extract_frame`, `analyze_audio`, `transcribe_media` (local engine), `get_job`, `list_projects`, `get_project`, `get_items`, `get_project_changes`, `search_resources`, `get_resource`, `preview_frames` |
| Free, edit the new draft the pack creates (approve once per session) | `create_project`, `add_text`, `update_text`, `import_srt`, `set_caption_style`, `set_crop`, `set_background`, `set_aspect_ratio`, `trim_clip`, `split_item`, `add_overlay`, `update_overlay`, `set_clip_audio`, `set_cover`, `export_project` |
| Cost credits, need sign-in or purchase: never pre-approve | `generate_tts`, `change_voice`, `set_text_voice`, `transcribe_media` with `engine:"cloud"`, `open_purchase_page`, `open_sign_in_page` |
| Delete or overwrite the user's existing content: never pre-approve | `delete_project`, `trash_project`, `clear_workspace`, `compress_*`, `concat_videos` |

Do not allow the whole VN service with a wildcard: it would include the last two rows.

## Not verified
- Whether these rules bring a real run down to 0-2 prompts (count the first real run; if the number is higher, revisit).
- Whether a rule with a wildcard in the middle of a path is matched by the host.
