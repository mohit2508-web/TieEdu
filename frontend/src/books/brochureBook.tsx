import { bookOf, makeGuide, type GuideDoc } from './guideEngine';
import colleges from './generated/brochures/tieedu-for-colleges.json';
import companies from './generated/brochures/company-prep-handbook.json';
import catalogue from './generated/brochures/course-catalogue.json';
import aiFirst from './generated/brochures/ai-first.json';
import parentsLab from './generated/brochures/agent-lab-for-parents.json';

/**
 * The Phase 5 brochures (BOOKS_LIBRARY_PLAN.md). Their content is built from live data by
 * scripts/build-brochure-content.mjs, so they match the website; this file only binds each
 * one to its registry entry and, where it fits, the reader's "Everything for you" list.
 */
export const CollegesBrochure = makeGuide(colleges as GuideDoc, bookOf('tieedu-for-colleges'), 'college');
export const CompanyHandbook = makeGuide(companies as GuideDoc, bookOf('company-prep-handbook'));
export const CourseCatalogue = makeGuide(catalogue as GuideDoc, bookOf('course-catalogue'));
export const AiFirstGuide = makeGuide(aiFirst as GuideDoc, bookOf('ai-first'));
export const AgentLabParents = makeGuide(parentsLab as GuideDoc, bookOf('agent-lab-for-parents'));
