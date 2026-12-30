export interface UndercoverPair {
  civilian: string;
  undercover: string;
}

export const UNDERCOVER_PACKS: Record<string, UndercoverPair[]> = {
  'Office / Tech': [
    { civilian: 'Zoom Call', undercover: 'Google Meet' },
    { civilian: 'Coffee Machine', undercover: 'Tea Kettle' },
    { civilian: 'Excel', undercover: 'Google Sheets' },
    { civilian: 'Laptop', undercover: 'Tablet' },
    { civilian: 'Standup Meeting', undercover: 'Sprint Retro' },
    { civilian: 'Keyboard', undercover: 'Mouse' },
    { civilian: 'Git Push', undercover: 'Git Merge' },
    { civilian: 'Slack', undercover: 'Teams' },
  ],
  'Desi Food': [
    { civilian: 'Samosa', undercover: 'Kachori' },
    { civilian: 'Masala Chai', undercover: 'Filter Coffee' },
    { civilian: 'Biryani', undercover: 'Pulao' },
    { civilian: 'Dosa', undercover: 'Uttapam' },
    { civilian: 'Pani Puri', undercover: 'Sev Puri' },
    { civilian: 'Butter Naan', undercover: 'Garlic Roti' },
    { civilian: 'Gulab Jamun', undercover: 'Rasgulla' },
  ],
  Anime: [
    { civilian: 'Naruto', undercover: 'Sasuke' },
    { civilian: 'Goku', undercover: 'Vegeta' },
    { civilian: 'Luffy', undercover: 'Zoro' },
    { civilian: 'Gojo', undercover: 'Sukuna' },
    { civilian: 'Pikachu', undercover: 'Raichu' },
  ],
  Cricket: [
    { civilian: 'Yorker', undercover: 'Bouncer' },
    { civilian: 'IPL', undercover: 'World Cup' },
    { civilian: 'Six', undercover: 'Four' },
    { civilian: 'Wicketkeeper', undercover: 'Slip Fielder' },
    { civilian: 'Spin', undercover: 'Swing' },
  ],
};

export const MEME_PROMPTS: Array<{ id: string; title: string; subtitle: string; bg: string }> = [
  { id: 'm1', title: '“Quick 5-min call”', subtitle: '47 minutes later…', bg: 'from-slate-800 to-rose-950' },
  { id: 'm2', title: 'Friday 5:58 PM', subtitle: 'When someone pushes to prod', bg: 'from-slate-800 to-amber-950' },
  { id: 'm3', title: 'Me pretending to type', subtitle: 'While checking Desk Arcade', bg: 'from-slate-800 to-cyan-950' },
  { id: 'm4', title: '“Works on my machine”', subtitle: 'Caption this bug report:', bg: 'from-slate-800 to-purple-950' },
  { id: 'm5', title: 'Office Pantry Alert', subtitle: 'Free samosas just arrived:', bg: 'from-slate-800 to-emerald-950' },
  { id: 'm6', title: 'Monday Morning Standup', subtitle: 'When the manager asks “any blockers?”', bg: 'from-slate-800 to-blue-950' },
];

