export interface ProgramLesson {
  number: number;
  title: string;
}

export interface Program {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  totalLessons: number;
  lessons: ProgramLesson[];
  status: "진행중" | "완료" | "예정";
  /** 표시 순서 (교회 설정 > 양육 과정에서 정한 경우에만 있음, 작을수록 앞) */
  sortOrder?: number;
}
