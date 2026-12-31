// The token manifest owns the paint and usage. Keep its design origin and
// a suitable live example here, including separate roles that share a value.
export const families = [
  ['Actions and focus', 'Use cue ivory for primary actions, saved choices and keyboard focus. Put dark text on an ivory fill. Outline a selected game and fill a selected opponent.', [
    ['ivory','Primary action','Cue ball','welcome'],
    ['ivory-hover','Action hover','Ivory + white','primary-hover'],
    ['selection','Selected game','Cue ball','setup-eight'],
    ['segment','Opponent','Cue ball','setup-eight'],
    ['inverse','On ivory','Page ink','replay-trace'],
    ['focus','Table focus','Cue ball','focus']
  ]],
  ['Live play and warnings', 'Keep 1-ball yellow for the shooter, calls, active tools, ratings and wins. Give rings an ink edge on cloth. Pair a red warning with a shape, such as the dashed ghost ball.', [
    ['accent','Live play','1 ball · amber 10','aim-called'],
    ['armed-face','Push out','Amber 3','push-armed'],
    ['accent-glow','Call ring','1 ball · 60%','aim-called'],
    ['accent-glow-strong','Called pocket','1 ball · 70%','aim-called'],
    ['danger-soft','Illegal contact','Warning ink','aim-wrong'],
    ['danger','Tip limit','Cue spot red','spin-offset']
  ]],
  ['Surfaces and edges', 'Place controls on a lighter step than their panel. Use the stronger edge for raised cards and keycaps. Keep the fine outlines around chart grids and potted balls separate from dividers.', [
    ['bg','Page','Page ink','toolbar'],
    ['bg2','Panel','Surface 1','settings'],
    ['kbd-face','Keycap','Surface 2','play-keys'],
    ['face','Control','Surface 3','equipment'],
    ['face-hover','Hover','Surface 4','hover'],
    ['line','Divider','Surface 4','settings'],
    ['edge','Control edge','Surface 6','equipment'],
    ['edge-strong','Card edge','Surface 7','result'],
    ['switch-off','Switch off','Surface 7','view-muted'],
    ['dial-tick','Dial marks','Surface 7','spin-swipe'],
    ['fine-line','Fine outline','Original divider','score-groups']
  ]],
  ['Text and symbols', 'Set reading text in warm ink. Keep enabled tools and game descriptions one step brighter than hints. Dim the whole control when it becomes unavailable.', [
    ['ink','Body text','Brand ink','settings'],
    ['mute','Supporting text','Ink 10','settings'],
    ['tool-ink','Enabled tools','Ink 11','toolbar'],
    ['tile-note','Game description','Ink 11','setup-eight'],
    ['code-ink','Code','Ink 11','article'],
    ['code-face','Code background','Page ink','article']
  ]],
  ['Over the table', 'Let the cloth show through the score and aiming controls. Use the densest surface behind the result so the figures remain legible over a busy rack.', [
    ['scrim-table','Phone shade','Page · 68%','score-groups'],
    ['scrim','Dialog backdrop','Page · 72%','settings'],
    ['glass-pod','Aim controls','Page · 84%','aim-fine'],
    ['glass-legend','Key legend','Page · 90%','play-keys'],
    ['glass-lens','Ring glass','Page · 20%','play-ring'],
    ['glass-spot','Ring buttons','Page · 55%','play-ring'],
    ['glass-lit','Ring button in use','White · 18%','play-ring-spin'],
    ['glass-card','Result card','Panel · 96%','result']
  ]]
];

export const roles = new Map(families.flatMap(([, , rows]) => rows.map(([id,label,origin,scene]) =>
  ['--' + id, {label,origin,scene}])));
