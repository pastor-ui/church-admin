/**
 * 거래 내역의 항목명을 항목 ID 기준 현재 이름으로 맞춰 보여 주는 화면용 헬퍼
 *
 *  - 수입·지출 항목이나 대분류의 이름을 바꾸면 확인 잠금된 달의 거래는 서버에서 다시 쓸 수 없으므로
 *    저장된 이름은 그대로 두고, 화면(모든 페이지·보고서·검색)에서만 현재 이름으로 읽습니다.
 *  - 항목 ID가 목록에 없는 거래(지워진 항목)는 저장된 이름을 그대로 씁니다.
 *  - 바뀌는 건이 없으면 같은 배열을 돌려주어 불필요한 다시 계산을 막습니다.
 */
import type { DeletedExpenseRecord, ExpenseRecord } from "@/modules/expenses/types";
import type { DeletedOfferingRecord, OfferingRecord } from "@/modules/offerings/types";
import type { ChurchSettings, ExpenseCategoryItem, OfferingCategoryItem } from "./types";

function mapChanged<T>(list: T[], fn: (item: T) => T): T[] {
  let changed = false;
  const next = list.map((item) => {
    const mapped = fn(item);
    if (mapped !== item) changed = true;
    return mapped;
  });
  return changed ? next : list;
}

function offeringNamer(categories: OfferingCategoryItem[]) {
  const byId = new Map(categories.map((c) => [c.id, c.name]));
  return (rec: OfferingRecord): OfferingRecord => {
    const name = rec ? byId.get(rec.categoryId) : undefined;
    return name === undefined || name === rec.categoryName
      ? rec
      : { ...rec, categoryName: name };
  };
}

function expenseNamer(categories: ExpenseCategoryItem[]) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  return (rec: ExpenseRecord): ExpenseRecord => {
    const cat = rec ? byId.get(rec.categoryId) : undefined;
    return !cat || (cat.name === rec.categoryName && cat.groupName === rec.groupName)
      ? rec
      : { ...rec, categoryName: cat.name, groupName: cat.groupName };
  };
}

type Named = {
  settings: Pick<ChurchSettings, "offeringCategories" | "expenseCategories">;
  offerings: OfferingRecord[];
  deletedOfferings: DeletedOfferingRecord[];
  expenses: ExpenseRecord[];
  deletedExpenses: DeletedExpenseRecord[];
};

export function withCurrentCategoryNames<T extends Named>(data: T): T {
  const offering = offeringNamer(data.settings.offeringCategories);
  const expense = expenseNamer(data.settings.expenseCategories);
  const offerings = mapChanged(data.offerings, offering);
  const expenses = mapChanged(data.expenses, expense);
  const deletedOfferings = mapChanged(data.deletedOfferings, (d) => {
    const record = offering(d.record);
    return record === d.record ? d : { ...d, record };
  });
  const deletedExpenses = mapChanged(data.deletedExpenses, (d) => {
    const record = expense(d.record);
    return record === d.record ? d : { ...d, record };
  });
  if (
    offerings === data.offerings &&
    expenses === data.expenses &&
    deletedOfferings === data.deletedOfferings &&
    deletedExpenses === data.deletedExpenses
  ) {
    return data;
  }
  return { ...data, offerings, expenses, deletedOfferings, deletedExpenses };
}
