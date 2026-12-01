/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const SEMESTER_LIST = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'] as const;
export type SemesterId = (typeof SEMESTER_LIST)[number];

export type CourseCategory = 'Core' | 'Lab' | 'Math & Sci' | 'GED';

export interface SyllabusCourse {
  code: string;
  title: string;
  credits: number;
  category: CourseCategory;
  focus: string;
}

export const CSE_SEMESTER_COURSES: Record<SemesterId, SyllabusCourse[]> = {
  '1st': [
    { code: 'CSE 111', title: 'Computer Fundamentals & Ethics', credits: 3.0, category: 'Core', focus: 'Hardware architecture, OS basics, academic integrity' },
    { code: 'CSE 112', title: 'Structured Programming (C)', credits: 3.0, category: 'Core', focus: 'Loops, pointers, arrays, functions & file I/O' },
    { code: 'CSE 113', title: 'Structured Programming Lab', credits: 1.5, category: 'Lab', focus: 'Hands-on C problem solving & algorithmic drills' },
    { code: 'MAT 111', title: 'Differential & Integral Calculus', credits: 3.0, category: 'Math & Sci', focus: 'Limits, differentiation, integration techniques' },
    { code: 'ENG 111', title: 'Communicative English', credits: 3.0, category: 'GED', focus: 'Technical writing, comprehension & viva presentation' },
  ],
  '2nd': [
    { code: 'CSE 121', title: 'Discrete Mathematics', credits: 3.0, category: 'Core', focus: 'Logic, set theory, combinatorics, graph theory' },
    { code: 'CSE 122', title: 'Object Oriented Programming (Java/C++)', credits: 3.0, category: 'Core', focus: 'Classes, inheritance, polymorphism & exception handling' },
    { code: 'CSE 123', title: 'OOP Sessional Lab', credits: 1.5, category: 'Lab', focus: 'Mini desktop GUI & OOP design patterns' },
    { code: 'EEE 121', title: 'Basic Electrical Engineering', credits: 3.0, category: 'Math & Sci', focus: 'DC/AC circuits, Kirchhoff laws, Thevenin theorem' },
    { code: 'MAT 121', title: 'Linear Algebra & Matrices', credits: 3.0, category: 'Math & Sci', focus: 'Vector spaces, eigenvalues & linear transforms' },
  ],
  '3rd': [
    { code: 'CSE 211', title: 'Data Structures', credits: 3.0, category: 'Core', focus: 'Stacks, queues, trees, heaps & hash tables' },
    { code: 'CSE 212', title: 'Data Structures Lab', credits: 1.5, category: 'Lab', focus: 'Competitive programming implementations in C++/Java' },
    { code: 'CSE 213', title: 'Digital Logic Design', credits: 3.0, category: 'Core', focus: 'Boolean algebra, K-Maps, flip-flops & counters' },
    { code: 'CSE 214', title: 'Digital Logic Design Lab', credits: 1.5, category: 'Lab', focus: 'Breadboard logic gates, multiplexers & registers' },
    { code: 'PHY 211', title: 'Engineering Physics', credits: 3.0, category: 'Math & Sci', focus: 'Waves, optics, semiconductors & modern physics' },
  ],
  '4th': [
    { code: 'CSE 221', title: 'Algorithms Analysis & Design', credits: 3.0, category: 'Core', focus: 'Divide & conquer, DP, greedy, BFS/DFS & shortest paths' },
    { code: 'CSE 222', title: 'Algorithms Lab', credits: 1.5, category: 'Lab', focus: 'Time complexity profiling & graph contest tasks' },
    { code: 'CSE 223', title: 'Computer Organization & Architecture', credits: 3.0, category: 'Core', focus: 'ALU, pipelining, cache memory & instruction cycles' },
    { code: 'STA 221', title: 'Probability & Statistics', credits: 3.0, category: 'Math & Sci', focus: 'Distributions, hypothesis testing & regression' },
    { code: 'ECO 221', title: 'Engineering Economics & Management', credits: 2.0, category: 'GED', focus: 'Cost analysis, budgeting & project feasibility' },
  ],
  '5th': [
    { code: 'CSE 311', title: 'Database Management Systems', credits: 3.0, category: 'Core', focus: 'ER modeling, normalization, SQL & transaction ACID' },
    { code: 'CSE 312', title: 'Database Systems Lab', credits: 1.5, category: 'Lab', focus: 'Relational schema design & SQL/NoSQL app backend' },
    { code: 'CSE 313', title: 'Microprocessors & Assembly Language', credits: 3.0, category: 'Core', focus: '8086 architecture, interrupts & interfacing' },
    { code: 'CSE 314', title: 'Theory of Computation', credits: 3.0, category: 'Core', focus: 'DFA, NFA, CFG, pushdown automata & Turing machines' },
    { code: 'CSE 315', title: 'Numerical Methods', credits: 3.0, category: 'Math & Sci', focus: 'Root finding, interpolation & numerical integration' },
  ],
  '6th': [
    { code: 'CSE 321', title: 'Operating Systems', credits: 3.0, category: 'Core', focus: 'Processes, CPU scheduling, deadlocks & virtual memory' },
    { code: 'CSE 322', title: 'Operating Systems Lab', credits: 1.5, category: 'Lab', focus: 'Linux shell scripting, threads & IPC synchronization' },
    { code: 'CSE 323', title: 'Computer Networks', credits: 3.0, category: 'Core', focus: 'TCP/IP, subnetting, routing protocols & DNS/HTTP' },
    { code: 'CSE 324', title: 'Computer Networks Lab', credits: 1.5, category: 'Lab', focus: 'Packet Tracer topology & socket programming' },
    { code: 'CSE 325', title: 'Software Engineering & SDLC', credits: 3.0, category: 'Core', focus: 'Agile, UML, SRS documentation & QA testing' },
  ],
  '7th': [
    { code: 'CSE 411', title: 'Compiler Design', credits: 3.0, category: 'Core', focus: 'Lexical analysis, LL/LR parsing & code optimization' },
    { code: 'CSE 412', title: 'Artificial Intelligence', credits: 3.0, category: 'Core', focus: 'Heuristic search, knowledge graphs & ML foundations' },
    { code: 'CSE 413', title: 'AI & Neural Computing Lab', credits: 1.5, category: 'Lab', focus: 'Python search agents, classification & evaluation' },
    { code: 'CSE 414', title: 'Web Engineering & Cloud Architecture', credits: 3.0, category: 'Core', focus: 'Full-stack TypeScript, REST APIs & Firebase/Cloud' },
    { code: 'CSE 400A', title: 'Thesis / Capstone Project Phase I', credits: 2.0, category: 'Lab', focus: 'Literature survey, proposal & system architecture' },
  ],
  '8th': [
    { code: 'CSE 421', title: 'Machine Learning & Data Mining', credits: 3.0, category: 'Core', focus: 'Supervised learning, clustering & model evaluation' },
    { code: 'CSE 422', title: 'Computer Security & Cryptography', credits: 3.0, category: 'Core', focus: 'Symmetric/RSA encryption, TLS & OWASP defense' },
    { code: 'CSE 423', title: 'Distributed Systems / IoT Elective', credits: 3.0, category: 'Core', focus: 'Consensus, fault tolerance & embedded edge nodes' },
    { code: 'CSE 400B', title: 'Thesis / Capstone Project Phase II', credits: 4.0, category: 'Lab', focus: 'Production build, empirical testing & final defense' },
  ],
};

export function getCoursesForSemester(semester: string): SyllabusCourse[] {
  if (semester in CSE_SEMESTER_COURSES) {
    return CSE_SEMESTER_COURSES[semester as SemesterId];
  }
  return [];
}
