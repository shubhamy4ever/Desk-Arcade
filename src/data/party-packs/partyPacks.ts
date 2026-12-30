export interface TabooCard {
  word: string;
  forbidden: [string, string, string, string, string];
}

export const TABOO_PACKS: Record<string, TabooCard[]> = {
  General: [
    { word: 'Umbrella', forbidden: ['rain', 'wet', 'open', 'shade', 'handle'] },
    { word: 'Passport', forbidden: ['travel', 'country', 'airport', 'visa', 'book'] },
    { word: 'Piano', forbidden: ['music', 'keys', 'black', 'white', 'play'] },
    { word: 'Volcano', forbidden: ['lava', 'mountain', 'erupt', 'fire', 'hot'] },
    { word: 'Mirror', forbidden: ['glass', 'reflect', 'face', 'look', 'self'] },
    { word: 'Calendar', forbidden: ['date', 'month', 'year', 'day', 'week'] },
  ],
  'Office / Tech': [
    { word: 'Standup', forbidden: ['meeting', 'daily', 'morning', 'agile', 'team'] },
    { word: 'Deadline', forbidden: ['time', 'late', 'finish', 'project', 'date'] },
    { word: 'Wi-Fi', forbidden: ['internet', 'router', 'wireless', 'signal', 'password'] },
    { word: 'Spreadsheet', forbidden: ['excel', 'row', 'column', 'cell', 'sheet'] },
    { word: 'Keyboard', forbidden: ['type', 'keys', 'laptop', 'mouse', 'letter'] },
    { word: 'Printer', forbidden: ['paper', 'ink', 'copy', 'scan', 'jam'] },
  ],
  'Desi Culture': [
    { word: 'Samosa', forbidden: ['fried', 'potato', 'triangle', 'chutney', 'snack'] },
    { word: 'Chai', forbidden: ['tea', 'milk', 'cup', 'ginger', 'hot'] },
    { word: 'Biryani', forbidden: ['rice', 'spice', 'chicken', 'hyderabad', 'pot'] },
    { word: 'Autorickshaw', forbidden: ['three', 'wheel', 'yellow', 'meter', 'ride'] },
    { word: 'Monsoon', forbidden: ['rain', 'season', 'july', 'cloud', 'umbrella'] },
  ],
  'Pop Culture / Sports': [
    { word: 'Cricket', forbidden: ['bat', 'ball', 'wicket', 'six', 'over'] },
    { word: 'Goalkeeper', forbidden: ['football', 'goal', 'save', 'gloves', 'net'] },
    { word: 'Marathon', forbidden: ['run', 'race', 'long', 'distance', 'km'] },
    { word: 'Superhero', forbidden: ['cape', 'power', 'save', 'villain', 'movie'] },
  ],
};

export const CHARADES_PACKS: Record<string, string[]> = {
  'Bollywood Classics & 2000s': ['Sholay', 'DDLJ', '3 Idiots', 'Lagaan', 'Hera Pheri', 'Munna Bhai MBBS', 'Kabhi Khushi Kabhie Gham'],
  'Modern Bollywood': ['Dangal', 'Gully Boy', 'Stree', 'Drishyam', 'Jawan', 'Pathaan', 'Zindagi Na Milegi Dobara'],
  Hollywood: ['Inception', 'Interstellar', 'The Dark Knight', 'Jurassic Park', 'Titanic', 'Toy Story', 'Avatar'],
  'South Indian Hits': ['Baahubali', 'RRR', 'KGF', 'Kantara', 'Vikram', 'Pushpa', 'Master'],
  'Web Series & Anime': ['Mirzapur', 'Panchayat', 'Sacred Games', 'Naruto', 'Attack on Titan', 'One Piece', 'Death Note'],
  'Actions / Idioms': ['Brushing teeth', 'Cooking maggi', 'Missing a bus', 'Typing furiously', 'Taking a selfie', 'Walking a dog'],
};

export const ONE_WORD_POOL: string[] = [
  'lighthouse', 'cactus', 'compass', 'glacier', 'hammock', 'lantern', 'orchestra',
  'penguin', 'pyramid', 'rainbow', 'submarine', 'telescope', 'tornado', 'treasure',
  'backpack', 'chocolate', 'diamond', 'fireworks', 'hospital', 'mountain', 'popcorn',
];

export const WHO_AM_I_POOL: string[] = [
  'Iron Man', 'Harry Potter', 'Sherlock Holmes', 'Spider-Man', 'Batman',
  'Naruto', 'MS Dhoni', 'Albert Einstein', 'Pirate Captain', 'Tech Lead',
  'Chef', 'Astronaut', 'Detective', 'Darth Vader', 'Yoda', 'Gandalf',
];

export const ANTAKSHARI_LETTERS: string[] = [
  'A', 'B', 'C', 'D', 'G', 'H', 'J', 'K', 'L', 'M', 'N', 'P', 'R', 'S', 'T', 'V', 'Y',
];

