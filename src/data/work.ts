import type { WorkProfile } from "@/types";

export const workProfiles: WorkProfile[] = [
  {
    id: "full-time",
    label: "Full Time Job",
    heading: "FULL TIME JOB - 3 AREAS OF FOCUS",
    areas: [
      {
        id: "product-leadership",
        title: "1. Product Leadership",
        tasks: [
          "Define Q3 roadmap",
          "Align with stakeholders",
          "Prioritize initiatives",
        ],
        nextUp: "Review roadmap feedback",
        progress: 65,
      },
      {
        id: "user-experience",
        title: "2. User Experience",
        tasks: ["Research user needs", "Improve onboarding", "Usability tests"],
        nextUp: "Synthesize research results",
        progress: 50,
      },
      {
        id: "growth-metrics",
        title: "3. Growth & Metrics",
        tasks: [
          "Analyze activation funnel",
          "Identify growth levers",
          "Report on KPIs",
        ],
        nextUp: "Review metrics dashboard",
        progress: 40,
      },
    ],
  },
  {
    id: "side-hustle",
    label: "Side Hustle",
    heading: "SIDE HUSTLE - 3 AREAS OF FOCUS",
    areas: [
      {
        id: "content-audience",
        title: "1. Content and Audience",
        tasks: [
          "Publish weekly field notes",
          "Interview three target readers",
          "Refresh newsletter welcome flow",
        ],
        nextUp: "Outline Friday essay",
        progress: 55,
      },
      {
        id: "product-development",
        title: "2. Product Development",
        tasks: [
          "Prototype paid resource hub",
          "Write onboarding checklist",
          "Test checkout handoff",
        ],
        nextUp: "Build first resource template",
        progress: 35,
      },
      {
        id: "distribution-growth",
        title: "3. Distribution and Growth",
        tasks: [
          "Plan partner swaps",
          "Review referral metrics",
          "Create launch sequence",
        ],
        nextUp: "Draft outreach list",
        progress: 25,
      },
    ],
  },
];
