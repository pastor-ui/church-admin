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
}
