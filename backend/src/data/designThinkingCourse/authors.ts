// Author profiles for "Design Thinking and Agile Methodology", taken from the
// author pages of the book (pp. ii-x). Added by scripts/add-design-thinking-authors.ts
// as UNVERIFIED with no consent date: an admin records each author's consent and
// verifies them in Admin → Course library → Authors before they appear publicly.
export interface AuthorSeed {
  id: string;
  slug: string;
  name: string;
  title: string;
  short_bio: string;
  bio: string;
  credentials: string[];
}

export const DESIGN_THINKING_AUTHORS: AuthorSeed[] = [
  {
    id: 'inst-purandar-sengupta',
    slug: 'purandar-sengupta',
    name: 'Purandar Sengupta',
    title: 'Master Trainer, Facilitator & Coach',
    short_bio: 'Master trainer in Design Thinking, instructional design and entrepreneurship; has trained over 6,000 trainers and faculty in India, Sri Lanka and Bangladesh.',
    bio: `Purandar Sengupta is a master trainer, facilitator and coach. He holds a CPD-UK accredited diploma in Design Thinking, is certified by IBM as an Enterprise Design Thinking Practitioner & Co-Creator and in User Experience Design, and holds Design Thinking certifications from Hewlett-Packard, the National Productivity Council (Government of India), the University of Sydney and the Asian Productivity Organization. In Agile, he is certified in Agile Project Management by Google and holds IBM's Agile Explorer certification.

He has trained more than 6,000 industrial trainers and academic faculty in India, Sri Lanka and Bangladesh on instructional design, participatory training methodology and Design Thinking — on behalf of NIESBUD (Government of India), AISECT, SASI Foundation, the Commonwealth Educational Media Centre for Asia (CEMCA) and Netaji Subhas Open University. He has authored learning materials for CEMCA and NIESBUD and co-authored books on facilitation and instructional design.`,
    credentials: [
      'CPD-UK accredited Diploma in Design Thinking',
      'IBM Enterprise Design Thinking Practitioner & Co-Creator',
      'Certified Facilitator in Social & Emotional Learning, UNESCO-MGIEP',
      'Certified Master Trainer, NIESBUD (Government of India)',
      'Agile Project Management, Google',
    ],
  },
  {
    id: 'inst-venkateshwara-rao-mannem',
    slug: 'venkateshwara-rao-mannem',
    name: 'Dr. Venkateshwara Rao Mannem',
    title: 'Management Educator and Social Development Practitioner',
    short_bio: 'Management educator, former Head of Management Studies and Dean of Placement & Entrepreneurship at SASI Institute of Technology & Engineering.',
    bio: `Dr. Venkateshwara Rao Mannem is a management educator and practitioner, and an expert in socio-economic development. He taught MBA students at SASI Institute of Technology & Engineering, Tadepalligudem, where he was Head of the Department of Management Studies and Dean of Placement & Entrepreneurship. His preferred subjects are human resource management, strategic management and marketing management.

He is a specialist in training methodology using participatory and inductive approaches, an entrepreneurship trainer certified by NIESBUD (Government of India), and a mentor to students in entrepreneurship and human-centred innovation. As a social development practitioner he works with NGOs and community-based organisations on project planning, proposal writing, evaluation, sensitisation and community-based innovation.`,
    credentials: ['PhD', 'Entrepreneurship Trainer certified by NIESBUD (Government of India)'],
  },
  {
    id: 'inst-mahesh-kadam',
    slug: 'mahesh-kadam',
    name: 'Dr. Mahesh Mahadeo Kadam',
    title: 'Associate Professor, Vaikunth Mehta National Institute of Cooperative Management, Pune',
    short_bio: 'Agri-economist and associate professor with experience in agribusiness incubation, start-ups and farmer producer companies.',
    bio: `Dr. Mahesh Mahadeo Kadam is an Associate Professor at the Vaikunth Mehta National Institute of Cooperative Management, Pune. He holds a PhD in agri-economics and has wide experience in teaching, research and extension, agribusiness incubation and start-ups in agriculture and allied activities — including agribusiness planning models and setting up farmer producer companies, cooperatives and self-help groups.`,
    credentials: ['PhD in Agri-Economics', 'Associate Professor, VAMNICOM, Pune'],
  },
];
