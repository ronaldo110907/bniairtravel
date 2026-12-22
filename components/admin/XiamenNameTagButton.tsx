"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import * as XLSX from "xlsx-js-style";
import JSZip from "jszip";

type DepartureGroup = {
  key: string;
  departureId: string | null;
  departureDate: string;
  product: string;
  teams: { id: string; name: string; count: number }[];
  peopleCount: number;
};

type NameTagPerson = {
  id: string;
  reservationId: string;
  name: string;
  passportLastName: string;
  passportFirstName: string;
};

const ITEMS_PER_PAGE = 10;

export default function XiamenNameTagButton() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState<DepartureGroup[]>([]);

  const [selectedGroup, setSelectedGroup] = useState<DepartureGroup | null>(
    null,
  );

  const [roster, setRoster] = useState<NameTagPerson[]>([]);
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const request = useRef(0);
  const people = useMemo(() => (selectedGroup?.teams ?? []).flatMap(team =>
    teamIds.includes(team.id) ? roster.filter(p => p.reservationId === team.id) : []
  ), [selectedGroup, teamIds, roster]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [previewPage, setPreviewPage] = useState(1);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [excelGenerating, setExcelGenerating] = useState(false);

  useEffect(() => {
    if (!open) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [open]);

  const totalPages = Math.max(1, Math.ceil(people.length / ITEMS_PER_PAGE));

  const previewPeople = useMemo(() => {
    const start = (previewPage - 1) * ITEMS_PER_PAGE;
    return people.slice(start, start + ITEMS_PER_PAGE);
  }, [people, previewPage]);

  function formatEnglishName(person: NameTagPerson) {
    const last = person.passportLastName.trim();
    const first = person.passportFirstName.trim();

    if (!last && !first) return "";

    if (last && first) {
      return `${last}/${first}`.toUpperCase();
    }

    return (last || first).toUpperCase();
  }
  function makeSafeFileName(value: string) {
    return value
      .replace(/[\\/:*?"<>|]/g, "")
      .replace(/\s+/g, "_")
      .trim();
  }

  function getNameStyle(text: string) {
    const length = text.replace(/\s/g, "").length;

    if (length >= 18) {
      return {
        className: "text-[11px]",
        warning: true,
      };
    }

    if (length >= 14) {
      return {
        className: "text-xs",
        warning: true,
      };
    }

    if (length >= 10) {
      return {
        className: "text-sm",
        warning: false,
      };
    }

    return {
      className: "text-base",
      warning: false,
    };
  }

  async function openModal() {
    const current = ++request.current;
    setOpen(true);
    setLoading(true);
    setSelectedGroup(null);
    setRoster([]);
    setGroups([]);
    setPreviewPage(1);

    try {
      const today = new Date();
      const todayString = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0"),
      ].join("-");

      const { data: reservations, error: reservationError } = await supabase
        .from("reservations")
        .select("id, name, product, departure_id, departure_date, status, reservation_people(id,is_guide)")
        .neq("status", "취소")
        .gte("departure_date", todayString)
        .order("departure_date", { ascending: true })
        .order("created_at", { ascending: true })
        .order("id", { ascending: true });

      if (current !== request.current) return;
      if (reservationError) {
        throw reservationError;
      }

      const map = new Map<string, DepartureGroup>();

      for (const reservation of reservations ?? []) {
        const departureDate = reservation.departure_date ?? "";
        const product = reservation.product ?? "상품명 없음";

        const key = reservation.departure_id || `${departureDate}__${product}`;

        const peopleCount = (reservation.reservation_people ?? []).filter(
          (person: { is_guide: boolean }) => !person.is_guide,
        ).length;
        const team = {
          id: String(reservation.id),
          name: reservation.name?.trim() || "예약자명 미등록",
          count: peopleCount,
        };

        const existing = map.get(key);

        if (existing) {
          existing.teams.push(team);
          existing.peopleCount += peopleCount;
        } else {
          map.set(key, {
            key,
            departureId: reservation.departure_id ?? null,
            departureDate,
            product,
            teams: [team],
            peopleCount,
          });
        }
      }

      const result = Array.from(map.values()).sort((a, b) =>
        a.departureDate.localeCompare(b.departureDate),
      );

      setGroups(result);
    } catch (error) {
      console.error("NAMETAG DEPARTURE LOAD ERROR", error);
      alert("네임택 출발일 목록을 불러오지 못했습니다.");
    } finally {
      if (current === request.current) setLoading(false);
    }
  }

  async function selectDeparture(group: DepartureGroup) {
    const current = ++request.current;
    setSelectedGroup(group);
    setTeamIds(group.teams.map(team => team.id));
    setPeopleLoading(true);
    setRoster([]);
    setPreviewPage(1);

    try {
      let reservationQuery = supabase
        .from("reservations")
        .select("id")
        .in("id", group.teams.map(team => team.id))
        .neq("status", "취소");

      if (group.departureId) {
        reservationQuery = reservationQuery.eq(
          "departure_id",
          group.departureId,
        );
      } else {
        reservationQuery = reservationQuery
          .eq("departure_date", group.departureDate)
          .is("departure_id", null);
      }

      const { data: reservations, error: reservationError } =
        await reservationQuery;

      if (current !== request.current) return;
      if (reservationError) {
        throw reservationError;
      }

      const reservationIds = (reservations ?? []).map((item) => item.id);

      if (reservationIds.length === 0) {
        return;
      }

      const { data, error: peopleError } = await supabase
        .from("reservation_people")
        .select(
          `
          id,
          reservation_id,
          name,
          passport_last_name,
          passport_first_name,
          sort_order,
          is_guide
        `,
        )
        .in("reservation_id", reservationIds)
        .eq("is_guide", false)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });

      if (current !== request.current) return;
      if (peopleError) {
        throw peopleError;
      }

      const cleaned = (data ?? [])
        .filter((person) => {
          const name = person.name?.trim() ?? "";

          if (!name) return false;

          if (/^예약자\s*\d+$/i.test(name)) {
            return false;
          }

          return true;
        })
        .map((person) => ({
          id: person.id,
          reservationId: String(person.reservation_id),
          name: person.name ?? "",
          passportLastName: person.passport_last_name ?? "",
          passportFirstName: person.passport_first_name ?? "",
        }));

      setRoster(cleaned);
    } catch (error) {
      console.error("NAMETAG PEOPLE LOAD ERROR", error);
      alert("네임택 명단을 불러오지 못했습니다.");
    } finally {
      if (current === request.current) setPeopleLoading(false);
    }
  }

  async function generatePdf() {
    if (!selectedGroup) {
      alert("출발일을 먼저 선택해주세요.");
      return;
    }

    if (people.length === 0) {
      alert("출력할 예약자가 없습니다.");
      return;
    }

    if (pdfGenerating) return;

    setPdfGenerating(true);

    try {
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const pages = Math.ceil(people.length / ITEMS_PER_PAGE);

      for (let pageIndex = 0; pageIndex < pages; pageIndex++) {
        if (pageIndex > 0) {
          pdf.addPage("a4", "portrait");
        }

        const pagePeople = people.slice(
          pageIndex * ITEMS_PER_PAGE,
          pageIndex * ITEMS_PER_PAGE + ITEMS_PER_PAGE,
        );

        const printPage = document.createElement("div");

        printPage.style.position = "fixed";
        printPage.style.left = "-10000px";
        printPage.style.top = "0";
        printPage.style.width = "210mm";
        printPage.style.height = "297mm";
        printPage.style.background = "#ffffff";
        printPage.style.fontFamily =
          '"Malgun Gothic", "맑은 고딕", Arial, sans-serif';

        document.body.appendChild(printPage);

        try {
          for (let index = 0; index < ITEMS_PER_PAGE; index++) {
            const person = pagePeople[index];

            const row = Math.floor(index / 2);
            const column = index % 2;

            const label = document.createElement("div");

            label.style.position = "absolute";
            label.style.width = "88.9mm";
            label.style.height = "52mm";
            label.style.left = column === 0 ? "12mm" : "109.1mm";
            label.style.top = `${18.5 + row * 52}mm`;

            label.style.display = "flex";
            label.style.flexDirection = "column";
            label.style.alignItems = "center";
            label.style.justifyContent = "center";

            label.style.boxSizing = "border-box";
            label.style.overflow = "hidden";
            label.style.whiteSpace = "nowrap";
            label.style.padding = "0 8px";

            if (person) {
              const koreanName = document.createElement("div");

              koreanName.textContent = person.name;
              koreanName.style.fontWeight = "900";
              koreanName.style.lineHeight = "1.1";
              koreanName.style.textAlign = "center";
              koreanName.style.color = "#111827";
              koreanName.style.maxWidth = "100%";

              const koreanLength = person.name.replace(/\s/g, "").length;

              if (koreanLength >= 8) {
                koreanName.style.fontSize = "30px";
              } else if (koreanLength >= 6) {
                koreanName.style.fontSize = "38px";
              } else if (koreanLength >= 5) {
                koreanName.style.fontSize = "44px";
              } else {
                koreanName.style.fontSize = "52px";
              }

              const englishName = formatEnglishName(person);

              const english = document.createElement("div");

              english.textContent = englishName || "영문명 미등록";

              english.style.marginTop = "12px";
              english.style.fontWeight = "700";
              english.style.lineHeight = "1.1";
              english.style.textAlign = "center";
              english.style.letterSpacing = "0.5px";
              english.style.color = "#1D4ED8";
              english.style.maxWidth = "100%";

              const englishLength = englishName.replace(/\s/g, "").length;

              if (englishLength >= 20) {
                english.style.fontSize = "16px";
              } else if (englishLength >= 16) {
                english.style.fontSize = "18px";
              } else if (englishLength >= 12) {
                english.style.fontSize = "21px";
              } else {
                english.style.fontSize = "24px";
              }

              const phone = document.createElement("div");

              phone.textContent = "HP:+82-10";
              phone.style.marginTop = "14px";
              phone.style.fontSize = "16px";
              phone.style.fontWeight = "700";
              phone.style.lineHeight = "1.1";
              phone.style.color = "#4B5563";
              phone.style.whiteSpace = "nowrap";
              phone.style.alignSelf = "stretch";
              phone.style.textAlign = "left";
              phone.style.paddingLeft = "18px";
              phone.style.transform = "none";

              label.appendChild(koreanName);
              label.appendChild(english);
              label.appendChild(phone);
            }

            printPage.appendChild(label);
          }

          const canvas = await html2canvas(printPage, {
            scale: 2,
            backgroundColor: "#ffffff",
            useCORS: true,
            logging: false,
          });

          const imageData = canvas.toDataURL("image/jpeg", 0.98);

          pdf.addImage(imageData, "JPEG", 0, 0, 210, 297, undefined, "FAST");
        } finally {
          document.body.removeChild(printPage);
        }
      }

      const safeProductName = makeSafeFileName(selectedGroup.product);

      const fileName =
        `${selectedGroup.departureDate}_` + `${safeProductName}_네임택.pdf`;

      pdf.save(fileName);
    } catch (error) {
      console.error("NAMETAG PDF ERROR", error);
      alert("네임택 PDF 생성 중 오류가 발생했습니다.");
    } finally {
      setPdfGenerating(false);
    }
  }

  async function generateExcel() {
    if (!selectedGroup) {
      alert("출발일을 먼저 선택해주세요.");
      return;
    }

    if (people.length === 0) {
      alert("출력할 예약자가 없습니다.");
      return;
    }

    if (excelGenerating) return;
    setExcelGenerating(true);
    try {
      const workbook = XLSX.utils.book_new();

      const totalPages = Math.ceil(people.length / ITEMS_PER_PAGE);

      for (let pageIndex = 0; pageIndex < totalPages; pageIndex++) {
        const pagePeople = people.slice(
          pageIndex * ITEMS_PER_PAGE,
          pageIndex * ITEMS_PER_PAGE + ITEMS_PER_PAGE,
        );

        const sheetData: string[][] = [];

        // 네임택 1칸당 한글 / 영문 / 휴대폰 3줄
        for (let row = 0; row < 5; row++) {
          const leftPerson = pagePeople[row * 2];
          const rightPerson = pagePeople[row * 2 + 1];

          sheetData.push([leftPerson?.name ?? "", "", rightPerson?.name ?? ""]);

          sheetData.push([
            leftPerson ? formatEnglishName(leftPerson) : "",
            "",
            rightPerson ? formatEnglishName(rightPerson) : "",
          ]);

          sheetData.push([
            leftPerson ? "HP:+82-10" : "",
            "",
            rightPerson ? "HP:+82-10" : "",
          ]);
        }

        const worksheet = XLSX.utils.aoa_to_sheet(sheetData);

        // V3250: 실제 Excel 인쇄에서 검증한 88.9mm 두 열과 9.1mm 간격.
        worksheet["!cols"] = [
          { width: 44.67259979248047 },
          { width: 4.629852294921875 },
          { width: 44.67259979248047 },
        ];

        // 검증된 출력본과 같은 행 높이. Excel의 화면/인쇄 치수 차이를 반영합니다.
        worksheet["!rows"] = Array.from({ length: 15 }, (_, index) => {
          const position = index % 3;

          if (position === 0) return { hpt: 62.25 };
          if (position === 1) return { hpt: 51.75 };

          return { hpt: 38.25 };
        });

        for (let row = 0; row < 5; row++) {
          for (const col of [0, 2]) {
            const person = pagePeople[row * 2 + (col === 0 ? 0 : 1)];

            if (!person) continue;

            const koreanRow = row * 3;
            const englishRow = koreanRow + 1;
            const phoneRow = koreanRow + 2;

            const koreanAddress = XLSX.utils.encode_cell({
              r: koreanRow,
              c: col,
            });

            const englishAddress = XLSX.utils.encode_cell({
              r: englishRow,
              c: col,
            });

            const phoneAddress = XLSX.utils.encode_cell({
              r: phoneRow,
              c: col,
            });

            const koreanLength = person.name.replace(/\s/g, "").length;
            const englishName = formatEnglishName(person);
            const englishLength = englishName.replace(/\s/g, "").length;

            let koreanFontSize = 39;

            if (koreanLength >= 8) {
              koreanFontSize = 22;
            } else if (koreanLength >= 6) {
              koreanFontSize = 28;
            } else if (koreanLength >= 5) {
              koreanFontSize = 33;
            }

            let englishFontSize = 18;

            if (englishLength >= 20) {
              englishFontSize = 12;
            } else if (englishLength >= 16) {
              englishFontSize = 14;
            } else if (englishLength >= 12) {
              englishFontSize = 16;
            }

            // 한글 이름
            worksheet[koreanAddress].s = {
              font: {
                name: "맑은 고딕",
                sz: koreanFontSize,
                bold: true,
                color: { rgb: "111827" },
              },
              alignment: {
                horizontal: "center",
                vertical: "bottom",
                shrinkToFit: true,
              },
            };

            // 영문 이름
            worksheet[englishAddress].s = {
              font: {
                name: "맑은 고딕",
                sz: englishFontSize,
                bold: true,
                color: { rgb: "1D4ED8" },
              },
              alignment: {
                horizontal: "center",
                vertical: "center",
                shrinkToFit: true,
              },
            };

            // 휴대폰 표시
            worksheet[phoneAddress].s = {
              font: {
                name: "맑은 고딕",
                sz: 15,
                bold: true,
                color: { rgb: "4B5563" },
              },
              alignment: {
                horizontal: "left",
                vertical: "top",
                indent: 2,
              },
            };
          }
        }

        // 오른쪽/아래쪽은 반올림으로 페이지가 넘어가지 않도록 여유를 둡니다.
        worksheet["!margins"] = {
          left: 11.5 / 25.4,
          right: 11 / 25.4,
          top: 20.5 / 25.4,
          bottom: 16 / 25.4,
          header: 0,
          footer: 0,
        };

        XLSX.utils.book_append_sheet(
          workbook,
          worksheet,
          totalPages === 1 ? "네임택" : `네임택${pageIndex + 1}`,
        );
      }

      const safeProductName = makeSafeFileName(selectedGroup.product);

      const fileName =
        `${selectedGroup.departureDate}_` + `${safeProductName}_네임택.xlsx`;

      // xlsx-js-style은 !pageSetup/!printArea를 저장하지 않으므로
      // 최종 XLSX의 표준 XML에 용지/배율/인쇄영역을 직접 기록합니다.
      const zip = await JSZip.loadAsync(
        XLSX.write(workbook, { type: "array", bookType: "xlsx" }),
      );
      const printAreas: string[] = [];
      for (let index = 0; index < workbook.SheetNames.length; index++) {
        const sheetPath = `xl/worksheets/sheet${index + 1}.xml`;
        const sheetFile = zip.file(sheetPath);
        if (!sheetFile) throw new Error("네임택 시트 파일이 없습니다.");
        const sheetXml = await sheetFile.async("string");
        zip.file(sheetPath, sheetXml.replace(
          /(<pageMargins\b[^>]*\/>)/,
          '$1<pageSetup paperSize="9" scale="100" orientation="portrait" usePrinterDefaults="0"/>',
        ));
        // 시트 이름은 위에서 생성한 '네임택' 또는 '네임택N'만 사용합니다.
        printAreas.push(
          `<definedName name="_xlnm.Print_Area" localSheetId="${index}">'${workbook.SheetNames[index]}'!$A$1:$C$15</definedName>`,
        );
      }
      const workbookFile = zip.file("xl/workbook.xml");
      if (!workbookFile) throw new Error("네임택 통합 문서 파일이 없습니다.");
      const workbookXml = await workbookFile.async("string");
      zip.file("xl/workbook.xml", workbookXml.replace(
        "</workbook>",
        `<definedNames>${printAreas.join("")}</definedNames></workbook>`,
      ));
      const blob = await zip.generateAsync({
        type: "blob",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error("NAMETAG EXCEL ERROR", error);
      alert("네임택 엑셀 생성 중 오류가 발생했습니다.");
    } finally {
      setExcelGenerating(false);
    }
  }

  function closeModal() {
    ++request.current;
    setOpen(false);
    setSelectedGroup(null);
    setRoster([]);
    setPreviewPage(1);
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="
          rounded-xl bg-blue-600 px-4 py-3
          text-sm font-bold text-white shadow-lg
          transition hover:bg-blue-700
        "
      >
        🏷️ 네임택 출력
      </button>

      {open && (
        <div className="fixed inset-0 z-[10000] overflow-y-auto bg-black/40 p-4">
          <div className="mx-auto my-6 w-full max-w-4xl rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-gray-900">
                  🏷️ 네임택 출력
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  {selectedGroup
                    ? "출력할 팀과 네임택을 확인해주세요."
                    : "출발일을 선택한 뒤 출력할 팀을 고를 수 있습니다."}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg px-3 py-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                ✕
              </button>
            </div>

            {!selectedGroup ? (
              <div className="mt-5 max-h-[65vh] space-y-2 overflow-y-auto">
                {loading ? (
                  <div className="py-12 text-center text-sm font-semibold text-gray-500">
                    출발일을 불러오는 중입니다...
                  </div>
                ) : groups.length === 0 ? (
                  <div className="py-12 text-center text-sm text-gray-500">
                    출력할 예약이 없습니다.
                  </div>
                ) : (
                  groups.map((group) => (
                    <button
                      key={group.key}
                      type="button"
                      onClick={() => selectDeparture(group)}
                      className="
                        w-full rounded-2xl border border-gray-200
                        px-4 py-4 text-left transition
                        hover:border-blue-300 hover:bg-blue-50
                      "
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="font-black text-gray-900">
                            {group.departureDate}
                          </p>

                          <p className="mt-1 text-sm font-semibold text-gray-700">
                            {group.product}
                          </p>
                          <span className="mt-2 flex flex-wrap gap-1.5">
                            {group.teams.map(team => (
                              <span key={team.id} className="rounded-md bg-blue-50 px-2 py-1 text-sm font-semibold text-blue-900">
                                {team.name} · {team.count}명
                              </span>
                            ))}
                          </span>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-lg font-black text-blue-600">
                            {group.peopleCount}명
                          </p>

                          <p className="text-xs text-gray-400">
                            예약 {group.teams.length}건
                          </p>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="mt-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gray-50 px-4 py-3">
                  <div>
                    <p className="font-black text-gray-900">
                      {selectedGroup.departureDate}
                    </p>

                    <p className="text-sm font-semibold text-gray-600">
                      {selectedGroup.product}
                    </p>
                    {selectedGroup.teams.length === 1 && (
                      <p className="text-sm font-bold text-blue-900">{selectedGroup.teams[0].name}</p>
                    )}
                  </div>

                  <div className="text-right">
                    <p className="font-black text-blue-600">
                      총 {people.length}명
                    </p>

                    <p className="text-xs text-gray-400">
                      예약 {selectedGroup.teams.length}건
                    </p>
                  </div>
                </div>

                {!peopleLoading && selectedGroup.teams.length > 1 && (
                  <fieldset disabled={pdfGenerating || excelGenerating} className="mb-4">
                    <legend className="mb-2 text-sm font-bold text-gray-800">출력할 팀 선택</legend>
                    <div className="flex flex-wrap gap-2">
                      {selectedGroup.teams.map(team => {
                        const count = roster.filter(person => person.reservationId === team.id).length;
                        const checked = count > 0 && teamIds.includes(team.id);
                        return (
                          <label key={team.id} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${checked ? "border-blue-300 bg-blue-50 text-blue-900" : "border-gray-200 text-gray-500"}`}>
                            <input type="checkbox" checked={checked} disabled={!count}
                              onChange={() => {
                                setTeamIds(ids => checked ? ids.filter(id => id !== team.id) : [...ids, team.id]);
                                setPreviewPage(1);
                              }}
                            />
                            {team.name} · {count ? `${count}명` : "출력 명단 없음"}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                {peopleLoading ? (
                  <div className="py-16 text-center text-sm font-semibold text-gray-500">
                    예약자 명단을 불러오는 중입니다...
                  </div>
                ) : people.length === 0 ? (
                  <div className="py-16 text-center text-sm text-gray-500">
                    {roster.length ? "출력할 팀을 선택해주세요." : "출력 가능한 명단이 없습니다."}
                  </div>
                ) : (
                  <>
                    <div className="mx-auto max-w-2xl rounded-2xl bg-gray-100 p-4">
                      <div className="grid grid-cols-2 gap-x-3 gap-y-0">
                        {Array.from({ length: 10 }).map((_, index) => {
                          const person = previewPeople[index];

                          return (
                            <div
                              key={index}
                              className="
                                  flex aspect-[88.9/52]
                                  items-center justify-center
                                  border border-gray-300
                                  bg-white px-3 text-center
                                "
                            >
                              {person ? (
                                <div className="min-w-0">
                                  <div className="max-w-full truncate text-[52px] font-black leading-tight text-gray-900">
                                    {person.name}
                                  </div>

                                  {(() => {
                                    const englishName =
                                      formatEnglishName(person);
                                    const nameStyle = getNameStyle(englishName);

                                    return (
                                      <>
                                        <div
                                          className={`
  mt-1 truncate font-bold tracking-wide text-[24px] text-blue-700
`}
                                        >
                                          {englishName || "영문명 미등록"}
                                        </div>
                                        <div className="mt-2 -translate-x-18 text-[18px] font-bold tracking-wide text-gray-600">
                                          HP:+82-10
                                        </div>
                                        {englishName && nameStyle.warning && (
                                          <div className="mt-1 text-[10px] font-semibold text-amber-500">
                                            ⚠ 긴 영문명 · 자동 축소
                                          </div>
                                        )}
                                      </>
                                    );
                                  })()}
                                </div>
                              ) : (
                                <span className="text-xs text-gray-300">
                                  빈 라벨
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPage((page) => Math.max(1, page - 1))
                        }
                        disabled={previewPage <= 1}
                        className="
                          rounded-xl border border-gray-200
                          px-4 py-2 text-sm font-bold
                          disabled:cursor-not-allowed
                          disabled:opacity-30
                        "
                      >
                        ← 이전
                      </button>

                      <span className="min-w-[90px] text-center text-sm font-black text-gray-700">
                        {previewPage} / {totalPages} 페이지
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPage((page) =>
                            Math.min(totalPages, page + 1),
                          )
                        }
                        disabled={previewPage >= totalPages}
                        className="
                          rounded-xl border border-gray-200
                          px-4 py-2 text-sm font-bold
                          disabled:cursor-not-allowed
                          disabled:opacity-30
                        "
                      >
                        다음 →
                      </button>
                    </div>
                  </>
                )}

                <div className="mt-5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      ++request.current;
                      setSelectedGroup(null);
                      setRoster([]);
                      setPreviewPage(1);
                    }}
                    className="
                      flex-1 rounded-xl border border-gray-200
                      px-4 py-3 font-bold text-gray-600
                      hover:bg-gray-50
                    "
                  >
                    ← 출발일 다시 선택
                  </button>

                  <button
                    type="button"
                    onClick={generateExcel}
                    disabled={excelGenerating || people.length === 0}
                    className="
    flex-1 rounded-xl bg-emerald-600
    px-4 py-3 font-bold text-white
    transition hover:bg-emerald-700
    disabled:cursor-not-allowed
    disabled:bg-gray-300
    disabled:text-gray-500
  "
                  >
                    {excelGenerating ? "엑셀 생성 중..." : "📊 엑셀 다운로드"}
                  </button>

                  <button
                    type="button"
                    onClick={generatePdf}
                    disabled={pdfGenerating || people.length === 0}
                    className="
    flex-1 rounded-xl bg-blue-600
    px-4 py-3 font-bold text-white
    transition hover:bg-blue-700
    disabled:cursor-not-allowed
    disabled:bg-gray-300
    disabled:text-gray-500
  "
                  >
                    {pdfGenerating ? "⏳ PDF 생성 중..." : "🖨️ PDF 다운로드"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
