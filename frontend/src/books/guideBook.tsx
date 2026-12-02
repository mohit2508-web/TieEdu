import { bookOf, makeGuide, type GuideDoc } from './guideEngine';
import studentGuide from './generated/guides/student-guide.json';
import parentGuide from './generated/guides/parent-guide.json';
import recruiterGuide from './generated/guides/recruiter-guide.json';
import tpoHandbook from './generated/guides/tpo-handbook.json';

/** The help guides as designed flipbooks (BOOKS_LIBRARY_PLAN.md, phase 4). Each keeps its own words. */
export const StudentGuide = makeGuide(studentGuide as GuideDoc, bookOf('student-guide'), 'student');
export const ParentGuide = makeGuide(parentGuide as GuideDoc, bookOf('parent-guide'), 'parent');
export const RecruiterGuide = makeGuide(recruiterGuide as GuideDoc, bookOf('recruiter-guide'), 'recruiter');
export const TpoHandbook = makeGuide(tpoHandbook as GuideDoc, bookOf('tpo-handbook'), 'college');
