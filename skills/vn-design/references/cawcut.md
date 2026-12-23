# Generated pictures and clips (CawCut, optional)

CawCut is an optional, closed-source service that generates images and videos with mainstream models. It needs a
sign-in, and generating costs CawCut credits. vn-design works fully without it.

## When to offer it

- An element needs a picture or a clip that VN's own items and the user's files cannot give, in a run with no pack or
  with a pack that turns CawCut on; or the user asks for generated media.
- Try the other sources first: VN presets, the user's own media, local tools, then CawCut.
- Offer it once. After a no, go on without it and do not bring it up again.
- In a pack run whose brief says `CawCut: off`, do not offer it unless the user asks for generated media.
- Never use it to reproduce a reference video: no frames of the reference, and no `reference-only` asset, go to CawCut.

## Connect

Look for CawCut's tools in this session. If there are none, tell the user how to connect and let them do it:

- MCP server: `https://mcp.cawcut.com/mcp`, sign-in in the browser. It needs no API key and no CawCut command line.
- Steps for each agent: <https://www.cawcut.com/mcp#skill-install>. Claude, ChatGPT and Gemini add it as a custom
  connector. Claude Code, Codex and other agents copy the setup prompt from that page, which connects the server and
  installs CawCut's skills.

Never ask for the user's password or a key, and do not sign in or create an account for them. If the session already
has CawCut's own skills or command line, use them; the rules below still apply.

## Before you generate

- Put it in the plan: what you will make (how many, shape, length), what goes to CawCut (the prompt, links, any file),
  the credits, and the download of the result. Start only after the user agrees.
- Give the price when CawCut can tell it beforehand; when it cannot, say so before you ask.
- The yes covers what you listed. Generating again, or one more, is a new question. Do not retry a failed generation on
  your own: it may be charged again.
- Write what was agreed in `BRIEF.md` (`Credits:`).
- What you send is uploaded to CawCut. The MCP server takes a text prompt, a product link or an HTTPS media URL, not a
  local file path; do not put the user's file on another host to make a link. CawCut's command line can send a local
  file: that is an upload, so list it.

## Into the VN project

1. Download the result into the work folder and look at it before you use it.
2. Add it to the project you are working on with VN's own tools (`add_clips`, `add_overlay` or `replace_media`).
3. Do not hand the files to a skill that imports into VN by itself, such as `cawcut-vn`, even when CawCut's generating
   skill says to: it would make a second project. Use one only when the user asks for that.
4. Tell the user which pictures or clips are generated.
