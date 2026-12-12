// data.js — fixed lists the app uses: subjects, presets, colours, quotes.

export const QUALIFICATIONS = {
  IGCSE: ["Accounting", "Agriculture", "Arabic", "Art and Design", "Bahasa Indonesia", "Biology", "Business", "Business Studies", "Chemistry", "Chinese", "Commerce", "Computer Science", "Design and Technology", "Drama", "Economics", "English as a Second Language", "English First Language", "English Language", "English Literature", "Enterprise", "Environmental Management", "Food and Nutrition", "French", "Further Pure Mathematics", "Geography", "German", "Global Citizenship", "Global Perspectives", "Greek", "History", "Human Biology", "ICT", "Islamic Studies", "Islamiyat", "Italian", "Japanese", "Latin", "Malay", "Marine Science", "Mathematics", "Additional Mathematics", "International Mathematics", "Music", "Pakistan Studies", "Physical Education", "Physical Science", "Physics", "Portuguese", "Psychology", "Religious Studies", "Sanskrit", "Science", "Sinhala", "Sociology", "Spanish", "Statistics", "Swahili", "Tamil"],
  GCSE: ["Art and Design", "Bengali", "Biology", "Business", "Chemistry", "Chinese", "Citizenship Studies", "Combined Science", "Computer Science", "Dance", "Design and Technology", "Drama", "Economics", "Electronics", "Engineering", "English Language", "English Literature", "Food Preparation and Nutrition", "French", "Further Mathematics", "Geography", "Geology", "German", "Hebrew", "History", "Italian", "Latin", "Mathematics", "Media Studies", "Music", "Panjabi", "Physical Education", "Physics", "Polish", "Psychology", "Religious Studies", "Sociology", "Spanish", "Statistics", "Urdu"],
  "A-Level": ["Accounting", "Art and Design", "Bengali", "Biology", "Business", "Chemistry", "Computer Science", "Dance", "Design and Technology", "Drama", "Economics", "English Language", "English Language and Literature", "English Literature", "Environmental Science", "French", "Further Mathematics", "Geography", "German", "History", "Law", "Mathematics", "Media Studies", "Music", "Panjabi", "Philosophy", "Physical Education", "Physics", "Polish", "Politics", "Psychology", "Religious Studies", "Sociology", "Spanish"],
  "IB Diploma": ["Biology", "Business Management", "Chemistry", "Classical Languages", "Computer Science", "Dance", "Design Technology", "Digital Society", "Economics", "Environmental Systems and Societies", "Film", "Geography", "Global Politics", "History", "Language A: Language and Literature", "Language A: Literature", "Language Ab Initio", "Language B", "Literature and Performance", "Mathematics: Analysis and Approaches", "Mathematics: Applications and Interpretation", "Music", "Philosophy", "Physics", "Psychology", "Social and Cultural Anthropology", "Sports, Exercise and Health Science", "Theatre", "Visual Arts", "World Religions", "Theory of Knowledge", "Extended Essay"],
  AP: ["2-D Art and Design", "3-D Art and Design", "African American Studies", "Art History", "Biology", "Business with Personal Finance", "Calculus AB", "Calculus BC", "Chemistry", "Chinese Language and Culture", "Comparative Government and Politics", "Computer Science A", "Computer Science Principles", "Cybersecurity", "Drawing", "English Language and Composition", "English Literature and Composition", "Environmental Science", "European History", "French Language and Culture", "German Language and Culture", "Human Geography", "Italian Language and Culture", "Japanese Language and Culture", "Latin", "Macroeconomics", "Microeconomics", "Music Theory", "Physics 1", "Physics 2", "Physics C: Electricity and Magnetism", "Physics C: Mechanics", "Precalculus", "Psychology", "Research", "Seminar", "Spanish Language and Culture", "Spanish Literature and Culture", "Statistics", "United States Government and Politics", "United States History", "World History: Modern"],
  SAT: ["Math", "Reading and Writing"],
  "American High School": ["Algebra 1", "Algebra 2", "American Government", "American Literature", "Art", "Biology", "Business", "Chemistry", "Civics", "Computer Science", "Creative Writing", "Economics", "English Language Arts", "Environmental Science", "Geometry", "Health", "Journalism", "Physical Education", "Physics", "Precalculus", "Psychology", "Statistics", "Trigonometry", "US History", "World History", "World Languages"],
};

export const PRESETS = {
  classic: { label: "Classic", focus: 25, short: 5, long: 15, hint: "25 / 5" },
  extended: { label: "Extended", focus: 50, short: 10, long: 20, hint: "50 / 10" },
  deep: { label: "Deep work", focus: 90, short: 20, long: 30, hint: "90 / 20" },
};

export const ACCENTS = {
  violet: "#7c6cf2",
  blue: "#3b82f6",
  teal: "#14b8a6",
  green: "#22c55e",
  amber: "#f59e0b",
  rose: "#f43f5e",
};

// Colours handed out to new subjects/projects in turn
export const SUBJECT_COLORS = ["#7c6cf2", "#3b82f6", "#14b8a6", "#22c55e", "#f59e0b", "#f43f5e", "#a855f7", "#06b6d4", "#ec4899", "#84cc16", "#f97316", "#64748b"];

export const TASK_TYPES = {
  task: "Task",
  homework: "Homework",
  revision: "Revision",
  assignment: "Assignment",
  work: "Work",
};

export const PRIORITIES = {
  high: { label: "High", rank: 0 },
  medium: { label: "Medium", rank: 1 },
  low: { label: "Low", rank: 2 },
  none: { label: "None", rank: 3 },
};

export const EVENT_TYPES = {
  exam: { label: "Exam", color: "#f43f5e" },
  deadline: { label: "Deadline", color: "#f59e0b" },
  meeting: { label: "Meeting", color: "#3b82f6" },
  revision: { label: "Revision", color: "#22c55e" },
  other: { label: "Other", color: "#64748b" },
};

export const REMINDERS = {
  "": "No reminder",
  "0": "At start time",
  "5": "5 minutes before",
  "15": "15 minutes before",
  "30": "30 minutes before",
  "60": "1 hour before",
  "1440": "1 day before",
};

export const SOUNDS = {
  bell: "Bell",
  chime: "Chime",
  digital: "Digital",
  soft: "Soft",
  custom: "Custom (upload)",
  none: "Silent",
};

export const AMBIENT = {
  rain: { label: "Rain", icon: "rain" },
  fire: { label: "Fireplace", icon: "flame" },
  cafe: { label: "Café", icon: "coffee" },
  white: { label: "White noise", icon: "wave" },
  nature: { label: "Nature", icon: "leaf" },
};

// Short original motivational lines — one is picked per day.
export const QUOTES = [
  "Small sessions, done daily, beat big plans done never.",
  "You don't need more time. You need the next 25 minutes.",
  "Start badly. Improve while moving.",
  "Discipline is choosing what you want most over what you want now.",
  "Every expert was once a beginner who kept going.",
  "Focus is a muscle. Today is a rep.",
  "Progress, not perfection.",
  "The hardest part is starting. Press play.",
  "One task. One timer. Full attention.",
  "Future you is counting on present you.",
  "Consistency turns ordinary days into extraordinary results.",
  "Clear the desk, clear the mind, begin.",
  "Done is a habit. Build it today.",
  "Your phone can wait. Your goals can't.",
  "Revise today what you'd panic about tomorrow.",
  "Deep work is rare — that's why it's valuable.",
  "Rest is part of the work. Take your breaks.",
  "A little better than yesterday is enough.",
  "Momentum loves a first step.",
  "Don't count the hours. Make the hours count.",
  "Hard questions now mean easy marks later.",
  "Protect your focus like it's your most valuable asset — because it is.",
  "Break it down until it's easy to begin.",
  "Show up. Even on the days it's hard.",
  "The plan works if you work the plan.",
  "Learning feels slow until suddenly it doesn't.",
  "Your streak is a promise to yourself. Keep it.",
  "Confidence comes from preparation.",
  "Finish what you start, then start something better.",
  "Today's effort is tomorrow's ease.",
];

export function quoteOfTheDay() {
  const d = new Date();
  const dayNumber = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  return QUOTES[dayNumber % QUOTES.length];
}
