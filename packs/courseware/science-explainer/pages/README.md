# Pages

An explainer video is a list of pages, and a page is one clip on VN's main track. VN has no page (sub-project)
tool, so a page is one of two kinds:

| Page | What it is | When to use it |
|---|---|---|
| Card | a navy colour clip with the title of the page above it | the narration makes a point that needs no picture |
| Picture | a picture the user gives, shown whole, with the title above it | the narration points at something: a photo, a diagram, a chart made elsewhere |

Rules for a page (see also `../rules.json`):

- One point for each page, and one to four sentences of narration.
- A title is a few words and fits in two lines.
- The time of a page comes from the narration: the page starts when its first sentence starts.
- A page changes into the next with a transition (a 0.6 s dissolve by default; it is a free VN transition and the user
  may pick another). A script of one page has nothing to change into, so it has no transition.

Layout, as fractions of the picture: the title is centred at 14% from the top, the captions at 84%. Both, and
their sizes (22 and 14: VN sizes in a 16:9 project are about half of those in a 9:16 one), change in
`build.params` of `../manifest.json`.
