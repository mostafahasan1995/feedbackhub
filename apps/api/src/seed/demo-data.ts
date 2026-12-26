/** The sample requests of the design prototype, written by our three seed users, with votes of eight more colleagues. */

export const users = {
  admin: {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'admin@feedbackhub.test',
    displayName: 'Ada Admin',
  },
  alice: {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'alice@feedbackhub.test',
    displayName: 'Alice Haddad',
  },
  bob: {
    id: '00000000-0000-4000-8000-000000000003',
    email: 'bob@feedbackhub.test',
    displayName: 'Bob Miller',
  },
};

/** Colleagues who only vote. They are in the database and not in Keycloak, so nobody signs in as one of them. */
export const colleagues = {
  chen: {
    id: '00000000-0000-4000-8000-000000000101',
    email: 'chen@feedbackhub.test',
    displayName: 'Chen Wei',
  },
  fatima: {
    id: '00000000-0000-4000-8000-000000000102',
    email: 'fatima@feedbackhub.test',
    displayName: 'Fatima Zahra',
  },
  grace: {
    id: '00000000-0000-4000-8000-000000000103',
    email: 'grace@feedbackhub.test',
    displayName: 'Grace Okafor',
  },
  jonas: {
    id: '00000000-0000-4000-8000-000000000104',
    email: 'jonas@feedbackhub.test',
    displayName: 'Jonas Berg',
  },
  lucia: {
    id: '00000000-0000-4000-8000-000000000105',
    email: 'lucia@feedbackhub.test',
    displayName: 'Lucía Romero',
  },
  omar: {
    id: '00000000-0000-4000-8000-000000000106',
    email: 'omar@feedbackhub.test',
    displayName: 'Omar Khalil',
  },
  priya: {
    id: '00000000-0000-4000-8000-000000000107',
    email: 'priya@feedbackhub.test',
    displayName: 'Priya Nair',
  },
  tom: {
    id: '00000000-0000-4000-8000-000000000108',
    email: 'tom@feedbackhub.test',
    displayName: 'Tom Becker',
  },
};

/** The ids from the migration "core". */
export const categories = {
  bug: '10000000-0000-4000-8000-000000000001',
  feature: '10000000-0000-4000-8000-000000000002',
  improvement: '10000000-0000-4000-8000-000000000003',
  question: '10000000-0000-4000-8000-000000000004',
};
export const statuses = {
  new: '20000000-0000-4000-8000-000000000001',
  underReview: '20000000-0000-4000-8000-000000000002',
  planned: '20000000-0000-4000-8000-000000000003',
  inProgress: '20000000-0000-4000-8000-000000000004',
  done: '20000000-0000-4000-8000-000000000005',
  declined: '20000000-0000-4000-8000-000000000006',
};

type Person = keyof typeof users;
export type Voter = Person | keyof typeof colleagues;

interface DemoRequest {
  title: string;
  description: string;
  category: keyof typeof categories;
  status: keyof typeof statuses;
  author: Person;
  daysAgo: number;
  pinned?: boolean;
  votes: Voter[];
  comments: { author: Person; daysAgo: number; body: string }[];
}

export const requests: DemoRequest[] = [
  {
    title: 'Dark mode for the whole workspace',
    description:
      'The dashboard is hard on the eyes during evening support shifts. A dark theme that follows the system setting would help everyone who works late.',
    category: 'feature',
    status: 'inProgress',
    author: 'bob',
    daysAgo: 41,
    pinned: true,
    votes: [
      'alice',
      'bob',
      'admin',
      'chen',
      'fatima',
      'grace',
      'jonas',
      'lucia',
      'omar',
      'priya',
      'tom',
    ],
    comments: [
      {
        author: 'alice',
        daysAgo: 30,
        body: 'The support floor has been asking for this since spring.',
      },
      {
        author: 'admin',
        daysAgo: 6,
        body: 'Design tokens are done. We are converting the reports screens now.',
      },
      {
        author: 'bob',
        daysAgo: 3,
        body: 'Please keep the charts readable, the current colours are very bright.',
      },
    ],
  },
  {
    title: 'Export expense reports to PDF',
    description:
      'Finance asks for a PDF every month and I rebuild it by hand from screenshots. One export button on the report page would save about an hour each time.',
    category: 'feature',
    status: 'planned',
    author: 'alice',
    daysAgo: 33,
    votes: [
      'alice',
      'bob',
      'admin',
      'chen',
      'fatima',
      'grace',
      'jonas',
      'lucia',
      'omar',
    ],
    comments: [
      {
        author: 'bob',
        daysAgo: 20,
        body: 'Finance would also like the cost centre on the first page.',
      },
      {
        author: 'alice',
        daysAgo: 12,
        body: 'Same here, I do this for six people.',
      },
    ],
  },
  {
    title: 'Search does not find archived projects',
    description:
      'Typing the exact name of an archived project returns nothing. I expected it to show up with an archived label.',
    category: 'bug',
    status: 'inProgress',
    author: 'alice',
    daysAgo: 19,
    votes: ['alice', 'bob', 'admin', 'chen', 'fatima', 'grace', 'priya', 'tom'],
    comments: [
      {
        author: 'admin',
        daysAgo: 15,
        body: 'Confirmed. Archived items are missing from the index.',
      },
    ],
  },
  {
    title: 'Single sign-on for the mobile app',
    description:
      'I sign in separately on my phone every week. It should use the same company account as the web app.',
    category: 'feature',
    status: 'underReview',
    author: 'alice',
    daysAgo: 27,
    votes: ['alice', 'bob', 'admin', 'jonas', 'lucia', 'omar'],
    comments: [
      {
        author: 'bob',
        daysAgo: 18,
        body: 'The weekly sign-out is the painful part.',
      },
      {
        author: 'admin',
        daysAgo: 9,
        body: 'We are checking what the identity provider supports on mobile.',
      },
    ],
  },
  {
    title: 'Slack message when my request changes status',
    description:
      'I only learn that something shipped when a colleague tells me. A short message with the new status would be enough.',
    category: 'feature',
    status: 'planned',
    author: 'bob',
    daysAgo: 22,
    votes: ['alice', 'bob', 'admin', 'priya', 'tom'],
    comments: [
      { author: 'bob', daysAgo: 10, body: 'Could we choose the channel?' },
    ],
  },
  {
    title: 'Bulk edit for timesheets',
    description:
      'Changing the project code on twenty entries means opening twenty dialogs. Let me select rows and change them together.',
    category: 'improvement',
    status: 'underReview',
    author: 'alice',
    daysAgo: 16,
    votes: ['alice', 'bob', 'chen', 'fatima'],
    comments: [
      {
        author: 'alice',
        daysAgo: 11,
        body: 'This would save me most of Friday afternoon.',
      },
    ],
  },
  {
    title: 'Calendar shows the wrong day for Sydney',
    description:
      'Meetings created in London after 14:00 appear a day early for the Sydney office.',
    category: 'bug',
    status: 'inProgress',
    author: 'bob',
    daysAgo: 9,
    votes: ['alice', 'bob', 'grace', 'jonas'],
    comments: [
      {
        author: 'admin',
        daysAgo: 7,
        body: 'Reproduced. The date is stored without a time zone.',
      },
      {
        author: 'alice',
        daysAgo: 5,
        body: 'Two client calls were missed because of this.',
      },
    ],
  },
  {
    title: 'Keyboard shortcuts for the request queue',
    description:
      'Our team clears around eighty tickets a day. Moving to the next one without the mouse would speed that up.',
    category: 'improvement',
    status: 'planned',
    author: 'bob',
    daysAgo: 35,
    votes: ['alice', 'bob', 'lucia'],
    comments: [],
  },
  {
    title: 'Faster loading on the reports page',
    description:
      'The quarterly report takes about twelve seconds to open. Loading the summary first and the table afterwards would already help.',
    category: 'improvement',
    status: 'done',
    author: 'bob',
    daysAgo: 64,
    votes: ['alice', 'bob', 'omar'],
    comments: [
      {
        author: 'admin',
        daysAgo: 8,
        body: 'Shipped last week. The summary now appears first.',
      },
      { author: 'alice', daysAgo: 7, body: 'Much better, thank you.' },
    ],
  },
  {
    title: 'Which holidays count in the leave planner?',
    description:
      'The planner shows some regional holidays but not others. I would like to know which list it uses before I book.',
    category: 'question',
    status: 'done',
    author: 'alice',
    daysAgo: 14,
    votes: [],
    comments: [
      {
        author: 'bob',
        daysAgo: 13,
        body: 'It uses the calendar of your office location. You can check it in your profile.',
      },
    ],
  },
  {
    title: 'Saved filters on the invoices list',
    description:
      'I set the same four filters every morning. Saving them as a named view would remove that step.',
    category: 'feature',
    status: 'underReview',
    author: 'alice',
    daysAgo: 12,
    votes: ['alice', 'bob', 'priya'],
    comments: [],
  },
  {
    title: 'Attachments larger than 10 MB fail silently',
    description:
      'The upload bar reaches the end and then disappears. There is no message and the file is not there.',
    category: 'bug',
    status: 'new',
    author: 'alice',
    daysAgo: 2,
    votes: ['bob', 'tom'],
    comments: [
      { author: 'bob', daysAgo: 1, body: 'Happens with video files too.' },
    ],
  },
  {
    title: 'Show who is on leave in the team directory',
    description:
      'Before I message someone I check the calendar separately. A small label next to the name would do.',
    category: 'feature',
    status: 'new',
    author: 'alice',
    daysAgo: 3,
    votes: ['alice', 'chen'],
    comments: [],
  },
  {
    title: 'Let me undo an archived message',
    description:
      'I archive by accident on the phone at least once a week and then have to search for it.',
    category: 'improvement',
    status: 'new',
    author: 'bob',
    daysAgo: 1,
    votes: ['bob', 'fatima'],
    comments: [],
  },
  {
    title: 'Guest access for contractors',
    description:
      'Contractors currently share one login. Limited guest accounts would be safer and easier to audit.',
    category: 'feature',
    status: 'underReview',
    author: 'bob',
    daysAgo: 24,
    votes: ['alice', 'grace'],
    comments: [
      {
        author: 'admin',
        daysAgo: 14,
        body: 'Security is reviewing the options.',
      },
    ],
  },
  {
    title: 'Two-column layout on tablets',
    description:
      'On a tablet the list takes the full width and every item opens a new page.',
    category: 'improvement',
    status: 'planned',
    author: 'bob',
    daysAgo: 30,
    votes: ['bob'],
    comments: [],
  },
  {
    title: 'Custom emoji reactions',
    description:
      'It would be fun to upload our own reactions for project channels.',
    category: 'feature',
    status: 'declined',
    author: 'alice',
    daysAgo: 52,
    votes: [],
    comments: [
      {
        author: 'admin',
        daysAgo: 40,
        body: 'Declined for now. We are putting this time into accessibility work.',
      },
    ],
  },
  {
    title: 'Onboarding checklist for new starters',
    description:
      'New colleagues ask the same ten questions in their first week. A checklist with links would answer most of them.',
    category: 'feature',
    status: 'done',
    author: 'alice',
    daysAgo: 75,
    votes: ['alice', 'bob', 'jonas'],
    comments: [
      {
        author: 'bob',
        daysAgo: 21,
        body: 'My last two hires used it. Works well.',
      },
    ],
  },
  {
    title: 'Is there a limit on API calls for internal tools?',
    description:
      'We are planning a nightly sync and want to stay within the limits.',
    category: 'question',
    status: 'new',
    author: 'bob',
    daysAgo: 1,
    votes: [],
    comments: [],
  },
  {
    title: 'Larger text option in the mobile app',
    description:
      'The text in tables does not follow the font size set on the phone.',
    category: 'improvement',
    status: 'new',
    author: 'bob',
    daysAgo: 4,
    votes: ['bob'],
    comments: [],
  },
  {
    title: 'Printing cuts off the last column',
    description: 'The weekly rota loses Sunday when printed on A4 in portrait.',
    category: 'bug',
    status: 'underReview',
    author: 'alice',
    daysAgo: 8,
    votes: [],
    comments: [
      { author: 'alice', daysAgo: 6, body: 'Landscape works as a workaround.' },
    ],
  },
  {
    title: 'Duplicate notifications after a comment',
    description:
      'I receive one email and two in-app notices for each comment on my requests.',
    category: 'bug',
    status: 'new',
    author: 'bob',
    daysAgo: 1,
    votes: [],
    comments: [],
  },
];
