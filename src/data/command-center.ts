import type {
  BriefPriority,
  DocumentItemGroup,
  MarketQuoteGroup,
  QuarterlyGoal,
  WorkoutExercise,
} from "@/types";

export const briefPriorities: BriefPriority[] = [
  {
    id: "roadmap-review",
    label: "Resolve the Q3 roadmap tradeoff",
    detail: "Decision block at 10:30 AM before stakeholder review.",
    category: "work",
  },
  {
    id: "strength-session",
    label: "Protect the afternoon training window",
    detail: "Upper-body strength session planned for 4:30 PM.",
    category: "fitness",
  },
  {
    id: "travel-transfer",
    label: "Move $600 to the travel fund",
    detail: "Complete after the monthly cash review.",
    category: "finance",
  },
  {
    id: "family-call",
    label: "Call Mom before dinner",
    detail: "Open window between 5:30 PM and 6:00 PM.",
    category: "personal",
  },
];

export const notesDocumentGroups: DocumentItemGroup[] = [
  {
    id: "notes",
    label: "Notes",
    items: [
      {
        id: "product-leadership-sync",
        title: "Product Leadership Sync",
        type: "Meeting notes",
        updated: "Today at 9:30 AM",
      },
      {
        id: "design-review-checkout",
        title: "Checkout Design Review",
        type: "Meeting notes",
        updated: "Yesterday at 2:00 PM",
      },
      {
        id: "growth-experiments-weekly",
        title: "Growth Experiments Weekly",
        type: "Meeting notes",
        updated: "Yesterday at 10:15 AM",
      },
      {
        id: "customer-research-readout",
        title: "Customer Research Readout",
        type: "Meeting notes",
        updated: "Monday at 3:45 PM",
      },
      {
        id: "platform-planning",
        title: "Platform Planning",
        type: "Meeting notes",
        updated: "Friday at 11:00 AM",
      },
    ],
  },
  {
    id: "documents",
    label: "Documents",
    items: [
      {
        id: "q3-roadmap-product-spec",
        title: "Q3 Roadmap Product Spec",
        type: "Google Doc",
        updated: "Read today",
      },
      {
        id: "mobile-onboarding-deck",
        title: "Mobile Onboarding Review Deck",
        type: "Slide deck",
        updated: "Read yesterday",
      },
      {
        id: "ai-notes-assistant-prd",
        title: "AI Notes Assistant PRD",
        type: "Google Doc",
        updated: "Read 2 days ago",
      },
      {
        id: "retention-metrics-readout",
        title: "Retention Metrics Readout",
        type: "Slide deck",
        updated: "Read 3 days ago",
      },
      {
        id: "enterprise-admin-spec",
        title: "Enterprise Admin Console Spec",
        type: "Google Doc",
        updated: "Read 4 days ago",
      },
    ],
  },
];

export const todaysWorkout: WorkoutExercise[] = [
  {
    id: "incline-press",
    name: "Incline dumbbell press",
    prescription: "4 sets x 8 reps",
    completed: true,
  },
  {
    id: "chest-supported-row",
    name: "Chest-supported row",
    prescription: "4 sets x 10 reps",
    completed: false,
  },
  {
    id: "overhead-press",
    name: "Standing overhead press",
    prescription: "3 sets x 8 reps",
    completed: false,
  },
  {
    id: "farmer-carry",
    name: "Farmer carry",
    prescription: "4 rounds x 40 m",
    completed: false,
  },
];

export const marketQuoteGroups: MarketQuoteGroup[] = [
  {
    id: "markets",
    label: "Markets",
    quotes: [
      {
        id: "sp-500",
        name: "S&P 500",
        symbol: "SPX",
        value: "6,143.82",
        change: "+0.42%",
        direction: "up",
      },
      {
        id: "nasdaq-composite",
        name: "Nasdaq Composite",
        symbol: "IXIC",
        value: "20,126.11",
        change: "+0.58%",
        direction: "up",
      },
      {
        id: "dow-jones",
        name: "Dow Jones Industrial Average",
        symbol: "DJIA",
        value: "44,892.30",
        change: "-0.12%",
        direction: "down",
      },
      {
        id: "russell-2000",
        name: "Russell 2000",
        symbol: "RUT",
        value: "2,318.46",
        change: "+0.26%",
        direction: "up",
      },
      {
        id: "ftse-100",
        name: "FTSE 100",
        symbol: "UKX",
        value: "8,742.19",
        change: "-0.08%",
        direction: "down",
      },
    ],
  },
  {
    id: "crypto",
    label: "Crypto",
    quotes: [
      {
        id: "bitcoin",
        name: "Bitcoin",
        symbol: "BTC",
        value: "$118,420",
        change: "+1.84%",
        direction: "up",
      },
      {
        id: "ethereum",
        name: "Ethereum",
        symbol: "ETH",
        value: "$6,280",
        change: "+2.16%",
        direction: "up",
      },
      {
        id: "solana",
        name: "Solana",
        symbol: "SOL",
        value: "$248.34",
        change: "-0.74%",
        direction: "down",
      },
      {
        id: "bnb",
        name: "BNB",
        symbol: "BNB",
        value: "$872.10",
        change: "+0.93%",
        direction: "up",
      },
      {
        id: "xrp",
        name: "XRP",
        symbol: "XRP",
        value: "$2.42",
        change: "-1.28%",
        direction: "down",
      },
    ],
  },
];

export const quarterlyGoals: QuarterlyGoal[] = [
  {
    id: "ship-onboarding",
    title: "Ship the onboarding redesign",
    area: "Work",
    progress: 68,
    nextMilestone: "Usability review on Friday",
  },
  {
    id: "run-consistency",
    title: "Build a 20-mile running week",
    area: "Fitness",
    progress: 55,
    nextMilestone: "Complete Saturday long run",
  },
  {
    id: "travel-fund",
    title: "Fund the autumn Italy trip",
    area: "Finance",
    progress: 42,
    nextMilestone: "Reach $4,000 saved",
  },
];
