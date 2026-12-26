import { TaskRecord } from './types';
import { TASKS_2007_2009 } from './chunk0_2007_2009';
import { TASKS_2010A } from './chunk0_2010a';
import { TASKS_2010B_2011T } from './chunk0_2010b_2011t';
import { TASKS_2011_2012 } from './chunk0_2011_2012';
import { TASKS_2013 } from './chunk0_2013';
import { TASKS_2014 } from './chunk0_2014';
import { TASKS_2015 } from './chunk0_2015';
import { TASKS_2016 } from './chunk0_2016';
import { TASKS_2017_2018T } from './chunk0_2017_2018t';
import { TASKS_2018 } from './chunk1_2018';
import { TASKS_2019 } from './chunk2_2019';
import { TASKS_2020 } from './chunk3_2020';
import { CHUNK4A_2021 } from './chunk4a_2021';
import { CHUNK4B_2021 } from './chunk4b_2021';
import { CHUNK5_2022_2023 } from './chunk5_2022_2023';
import { CHUNK6_2024_2025 } from './chunk6_2024_2025';
import { CHUNK7_2026 } from './chunk7_2026';

export const TASKS_DATA: TaskRecord[] = [
  ...TASKS_2007_2009,
  ...TASKS_2010A,
  ...TASKS_2010B_2011T,
  ...TASKS_2011_2012,
  ...TASKS_2013,
  ...TASKS_2014,
  ...TASKS_2015,
  ...TASKS_2016,
  ...TASKS_2017_2018T,
  ...TASKS_2018,
  ...TASKS_2019,
  ...TASKS_2020,
  ...CHUNK4A_2021,
  ...CHUNK4B_2021,
  ...CHUNK5_2022_2023,
  ...CHUNK6_2024_2025,
  ...CHUNK7_2026,
];
