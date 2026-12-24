import { attendancehistory } from './attendancehistory';
import { examschedule } from './examschedule';
import { assignments } from './assignments';
import { attendance } from './attendance';
import { auth } from './auth';
import { classes } from './classes';
import { classlog } from './classlog';
import { common } from './common';
import { communication } from './communication';
import { dashboard } from './dashboard';
import { errors } from './errors';
import { exams } from './exams';
import { help } from './help';
import { leave } from './leave';
import { marks } from './marks';
import { notifications } from './notifications';
import { pay } from './pay';
import { profile } from './profile';
import { remarks } from './remarks';
import { inbox } from './inbox';
import { push } from './push';
import { results } from './results';
import { schedule } from './schedule';
import { settings } from './settings';
import { students } from './students';
import { studentattendance } from './studentattendance';
import { syllabus } from './syllabus';

/**
 * English is the source of truth: Hindi must have exactly the same keys (the type enforces it).
 * Each namespace lives in its own file (`en/<ns>.ts` + `hi/<ns>.ts`) so screens never edit the same file.
 */
export const en = { ...common, ...auth, ...errors, ...settings, ...dashboard, ...classes, ...students, ...attendance, ...marks, ...exams, ...results, ...assignments, ...schedule, ...notifications, ...communication, ...classlog, ...syllabus, ...profile, ...pay, ...help, ...leave, ...remarks, ...studentattendance, ...attendancehistory, ...examschedule, ...inbox, ...push } as const;
