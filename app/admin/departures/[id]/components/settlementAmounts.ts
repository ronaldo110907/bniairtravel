export type CostItem = { name: string; amount: number };

export function readCostItems(items: CostItem[] | null | undefined, legacy: number): CostItem[] {
  if (Array.isArray(items)) return items;
  return legacy ? [{ name: "기존 기타비용", amount: Number(legacy) }] : [];
}

export function settlementAmounts({
  peopleCount, paidPeopleCount, unitPrice, airfare, landCost, otherCost, guideFee, costItems, salesItems,
}: {
  peopleCount: number;
  paidPeopleCount: number;
  unitPrice: number;
  airfare: number;
  landCost: number;
  otherCost: number;
  guideFee?: number | null;
  costItems?: CostItem[] | null;
  salesItems?: CostItem[] | null;
}) {
  const guideCount = peopleCount - paidPeopleCount;
  const productSales = unitPrice * paidPeopleCount;
  // 구 정산의 null만 항공료 기준을 유지한다. 직접 입력한 0원도 유효하다.
  const guideSales = guideCount > 0 ? Number(guideFee ?? airfare * guideCount) : 0;
  const extraSales = (salesItems ?? []).reduce((sum, item) => sum + Number(item.amount), 0);
  const totalPrice = productSales + guideSales + extraSales;
  const totalAirfare = airfare * peopleCount;
  const totalLandCost = landCost * paidPeopleCount;
  const extraTotal = readCostItems(costItems, otherCost).reduce((sum, item) => sum + Number(item.amount), 0);
  const totalCost = totalAirfare + totalLandCost + extraTotal;
  return {
    guideCount, productSales, guideSales, extraSales, totalPrice, totalAirfare, extraTotal,
    totalLandCost, totalCost, profit: totalPrice - totalCost,
  };
}
