// Author profiles for "Instructional Design & Learner Experience Design", in the
// book's byline order. Taken from the book's author pages and from Purandar
// Sengupta's profile (supplied by the owner, 2026-12-15). Only professional
// details: no address, phone, email or signature.
//
// Added by scripts/add-instructional-design-authors.ts as UNVERIFIED with no
// consent date: an admin records each author's consent and verifies them in
// Admin → Course library → Authors before they appear publicly.
import type { AuthorSeed } from '../designThinkingCourse/authors';

export const INSTRUCTIONAL_DESIGN_AUTHORS: AuthorSeed[] = [
  {
    id: 'inst-purandar-sengupta',
    slug: 'purandar-sengupta',
    name: 'Purandar Sengupta',
    title: 'Master Trainer, Facilitator & Coach',
    short_bio:
      'Master Trainer with NIESBUD (Government of India); has trained more than 6,000 trainers and faculty in India, Sri Lanka and Bangladesh in instructional design and Design Thinking.',
    bio: `Purandar Sengupta is a master trainer, facilitator and coach. He works as a Master Trainer with NIESBUD (Government of India) and as a facilitator with the RKVY-RAFTAAR incubator at NIAM and with XLRI. His work centres on turning what people know into what they can actually do: Design Thinking, entrepreneurship development, enterprise management and organisation development interventions such as Appreciative Inquiry and Force-Field Analysis.

He has trained more than 6,000 industrial trainers and academic faculty in India, Sri Lanka and Bangladesh in instructional design, participatory training methodology and Design Thinking, on behalf of NIESBUD, AISECT, SASI Foundation, the Commonwealth Educational Media Centre for Asia (CEMCA) and Netaji Subhas Open University. He has written training manuals for NIESBUD and CEMCA, and co-authored books on facilitation, instructional design, Design Thinking and psychosocial mentoring.

He is a Certified Instructional Designer (HRCI), a certified Master Trainer and Facilitator (HRCI and SHRM), an IBM Enterprise Design Thinking Practitioner, and holds a Fellowship in Training, Coaching and Counselling (HRCI).`,
    credentials: [
      'Master Trainer, NIESBUD (Government of India)',
      'Certified Instructional Designer (HRCI)',
      'Certified Master Trainer & Facilitator (HRCI & SHRM)',
      'IBM Enterprise Design Thinking Practitioner; CPD-UK Diploma in Design Thinking',
      'Certified Facilitator in Social & Emotional Learning, UNESCO-MGIEP',
      'Fellowship in Training, Coaching & Counselling (HRCI)',
    ],
  },
  {
    id: 'inst-papiya-upadhyay',
    slug: 'papiya-upadhyay',
    name: 'Dr. Papiya Upadhyay',
    title: 'Assistant Professor of Education, Netaji Subhas Open University',
    short_bio:
      'Assistant Professor in the School of Education, Netaji Subhas Open University, Kolkata; teaching and research in education since 2006.',
    bio: `Dr. Papiya Upadhyay (M.Sc., M.A., Ph.D.) is an Assistant Professor of Education in the School of Education at Netaji Subhas Open University, Kolkata, where she also coordinates academic programmes. She has worked in teaching, research and extension in higher education since 2006.

Her interests are the psychology of teaching and learning, educational technology, teacher education and education for sustainable development. She has more than 50 national and international publications, has developed MOOCs as course coordinator and instructor, and is an advocate of blended learning. She has completed national and international research projects, with sponsorship and fellowships from organisations including the Commonwealth of Learning.`,
    credentials: ['Ph.D.', 'Assistant Professor of Education, Netaji Subhas Open University', 'More than 50 publications'],
  },
  {
    id: 'inst-venkateshwara-rao-mannem',
    slug: 'venkateshwara-rao-mannem',
    name: 'Dr. Venkateshwara Rao Mannem',
    title: 'Management Educator and Social Development Practitioner',
    short_bio:
      'Management educator, former Head of Management Studies and Dean of Placement & Entrepreneurship at SASI Institute of Technology & Engineering.',
    bio: `Dr. Venkateshwara Rao Mannem is a management educator and practitioner, and an expert in socio-economic development. He taught MBA students at SASI Institute of Technology & Engineering, Tadepalligudem, where he was Head of the Department of Management Studies and Dean of Placement & Entrepreneurship. His preferred subjects are human resource management, strategic management and marketing management.

He is a specialist in training methodology using participatory and inductive approaches, an entrepreneurship trainer certified by NIESBUD (Government of India), and a mentor to students in entrepreneurship and human-centred innovation. As a social development practitioner he works with NGOs and community-based organisations on project planning, proposal writing, evaluation, sensitisation and community-based innovation.`,
    credentials: ['PhD', 'Entrepreneurship Trainer certified by NIESBUD (Government of India)'],
  },
  {
    id: 'inst-rajdeep-deb',
    slug: 'rajdeep-deb',
    name: 'Dr. Rajdeep Deb',
    title: 'Academician, Content Expert and Creativity Specialist',
    short_bio:
      'Creativity and innovation specialist who trains higher-education teachers in Design Thinking, SCAMPER and game-based digital learning.',
    bio: `Dr. Rajdeep Deb is an academician and content expert who specialises in creativity and innovation. He facilitates creative tools and methods such as Design Thinking, SCAMPER, lateral thinking and mind mapping, and supports higher-education teachers in building smart digital classes and engaging learners through digital games and simulations.

He is a member of the All India Board of Vocational Education of AICTE. He has developed training programmes for companies including Hilti, Wipro, JCB and Mazak, and has designed educational programmes, resources, skill competitions and reports for organisations such as IGNOU, IUCEE, CEMCA, NIESBUD, NSDC, RSLDC and AATM.`,
    credentials: ['Member, All India Board of Vocational Education, AICTE'],
  },
];
