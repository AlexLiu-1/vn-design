# Prompts

Ask which effect the user wants: `underline`, `marker`, `redact`, `dim-progress`, `karaoke`, `stamp`, `drop`, `emoji`, `speaker`, `weight`, `slice`, `blur-in`, `stack`, `teleprompter` or `timeline`. If they want an effect VN has of its own (a highlighted word, a word that pops, a typewriter), use VN's caption styles and text animations through VN MCP instead of this pack.

Ask for the captions as an SRT file with one short line a caption (about four words). A longer caption can be cut first:

`vn-design captions group --srt captions.srt --max-words 4 --out short.srt`

Then place and time the words, and give the result to the build as facts:

`vn-design captions words --srt short.srt --size 19 --y 0.85 --aspect 16:9 --out words.json`

For `marker`, add `--keywords word1,word2` to choose the words that get the highlighter (one a caption); without it the longest word of each caption gets it.

For `emoji`, add `--emoji word=🔥,other=✨` (without it a sparkle goes over each caption's keyword). For `speaker`, write each caption as `Name: words` and add `--speakers`: the names are taken off and each speaker gets a colour.

For `stack`, add `--stack --y 0.5` (and `--key-scale 1.7`): captions of about six words stack into three or four lines; the other effects want one short line.

The file holds `{ "timeline": ... }`: merge it into the facts of the stages rough and style.
