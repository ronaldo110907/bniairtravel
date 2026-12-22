export function settlementAmounts({
  peopleCount, paidPeopleCount, unitPrice, airfare, landCost, otherCost,
}: {
  peopleCount: number;
  paidPeopleCount: number;
  unitPrice: number;
  airfare: number;
  landCost: number;
  otherCost: number;
}) {
  const guideCount = peopleCount - paidPeopleCount;
  const productSales = unitPrice * paidPeopleCount;
  // 인솔자는 항공 원가와 같은 금액을 받고 상품가와 랜드비에서는 제외한다.
  const guideSales = airfare * guideCount;
  const totalPrice = productSales + guideSales;
  const totalAirfare = airfare * peopleCount;
  const totalLandCost = landCost * paidPeopleCount;
  const totalCost = totalAirfare + totalLandCost + Number(otherCost);
  return {
    guideCount, productSales, guideSales, totalPrice, totalAirfare,
    totalLandCost, totalCost, profit: totalPrice - totalCost,
  };
}
