"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import * as XLSX from "xlsx-js-style";
import PersonCard from "@/components/PersonCard";
import PersonForm from "@/components/PersonForm";
import { Fragment } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import InvoiceModal from "@/components/InvoiceModal";
import ReservationPayments from "@/components/admin/ReservationPayments";
import ReservationRoomAssignment from "@/components/admin/ReservationRoomAssignment";
import ReservationConfirmationDownload from "@/components/admin/ReservationConfirmationDownload";
import { useDispatchRequestStatus } from "@/lib/useDispatchRequestStatus";
import TravelContractModal from "@/components/contract/TravelContractModal";
import { summarizeReservations, summarizeDateSeats, type SeatDeparture } from "@/lib/reservationTotals";

type ReservationPeople = {
  id: string;
  reservation_id: string;
  name: string;
  passport_image: string | null;
  passport_name: string | null;
  passport_last_name: string | null;
  passport_first_name: string | null;
  passport_number: string | null;
  passport_birth: string | null;
  passport_expiry: string | null;
  passport_issue: string | null;
  passport_sex: string | null;
  passport_nationality: string | null;
  sort_order: number;

  is_guide: boolean;
};

type Product = {
  id: string;
  title: string;

  requires_entry_declaration?: boolean;
  entry_declaration_url?: string | null;

  requires_qcode?: boolean;
  qcode_url?: string | null;
};

type Departure = {
  id: string;
  product_id: string;
  departure_date: string;
  course: string;
  variant: string | null;
  price: number | null;
};

type Partner = {
  id: string;
  name: string;
  phone: string | null;
  mobile: string | null;
};

function ReservationHeader({ onAdd, onRefresh, loading }: {
  onAdd: () => void;
  onRefresh: () => void;
  loading: boolean;
}) {
  const header = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      setCompact(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function actions(small: boolean) {
    const size = small ? "px-2 py-2 text-xs sm:px-4 sm:text-sm" : "px-5 py-3 text-sm";
    return (
      <div className="flex shrink-0 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onAdd}
          className={`rounded-xl bg-blue-600 font-bold text-white transition hover:bg-blue-700 ${size}`}
        >
          ➕ 예약 등록
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className={`rounded-xl border border-gray-200 bg-white font-bold text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:opacity-60 ${size}`}
        >
          {loading ? "갱신 중…" : "🔄 새로고침"}
        </button>
      </div>
    );
  }

  return (
    <>
      <div ref={header} className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0f172a] text-xl text-white">
            ✈
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-gray-900">예약 관리 센터</h1>
            <p className="mt-1 text-sm text-gray-500">
              청주공항 출발 여행상품 예약 및 상담 관리 시스템
            </p>
          </div>
        </div>
        {actions(false)}
      </div>
      {compact && (
        <div className="fixed inset-x-0 top-0 z-30 bg-white shadow-md print:hidden">
          <div className="mx-auto flex h-[60px] max-w-[1600px] items-center justify-between gap-2 px-3 sm:px-7 lg:px-10">
            <span className="truncate text-sm font-black text-gray-900 sm:text-lg">
              <span className="hidden sm:inline">✈ </span>예약 관리 센터
            </span>
            {actions(true)}
          </div>
        </div>
      )}
    </>
  );
}

function PartnerNameInput({
  partners, value, onChange, onSelect, className,
}: {
  partners: Partner[];
  value: string;
  onChange: (name: string) => void;
  onSelect: (partner: Partner) => void;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  const query = value.replace(/\s/g, "").toLowerCase();
  const matches = open && query
    ? partners.filter(partner =>
        partner.name.replace(/\s/g, "").toLowerCase().includes(query),
      ).slice(0, 10)
    : [];

  return (
    <div
      className="relative"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (event.key === "Escape" && matches.length) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <input
        type="text"
        aria-label="예약자명 또는 거래처명"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={event => {
          onChange(event.target.value);
          setOpen(true);
        }}
        className={className}
        placeholder="예약자명 또는 거래처명을 입력하세요."
        autoComplete="off"
      />
      {matches.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-xl border bg-white shadow-lg">
          {matches.map(partner => (
            <button
              key={partner.id}
              type="button"
              onMouseDown={event => event.preventDefault()}
              onClick={() => {
                onSelect(partner);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between border-b px-4 py-3 text-left last:border-b-0 hover:bg-blue-50 focus:bg-blue-50"
            >
              <div>
                <div className="font-semibold text-gray-900">🏢 {partner.name}</div>
                <div className="mt-1 space-y-0.5 text-xs text-gray-500">
                  {partner.phone && <div>☎ {partner.phone}</div>}
                  {partner.mobile && <div>📱 {partner.mobile}</div>}
                  {!partner.phone && !partner.mobile && <div>등록된 연락처 없음</div>}
                </div>
              </div>
              <span className="text-xs font-semibold text-blue-600">선택</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type Reservation = {
  people_count?: number | null;
  filter_product?: string;
  seat_usage?: "pool" | "separate" | "unknown";
  id: string;
  name: string;
  phone: string;
  mobile?: string | null;
  product: string;
  departure_date: string;
  message: string;
  status: string;
  memo: string | null;
  created_at: string;

  passport_image: string | null;
  passport_name: string | null;
  passport_number: string | null;
  passport_birth: string | null;
  passport_issue: string | null;
  passport_expiry: string | null;
  passport_country: string | null;

  departure_id: string;
  departure_price?: number;
  departure_variant?: string | null;

  people?: ReservationPeople[];
  reservation_people?: ReservationPeople[];
  itinerary_file?: string | null;

  entry_declaration_file?: string | null;
  qcode_file?: string | null;
};
const STATUS_OPTIONS = ["대기", "확정", "취소"];
const PAGE_SIZE = 20;

function formatDepartureHeading(value: string) {
  if (value === "미지정") return "출발일 미지정";
  const weekday = new Date(value + "T00:00:00Z").getUTCDay();
  return Number.isNaN(weekday) ? value : `${value} (${"일월화수목금토"[weekday]})`;
}

function RemainingSeats({ seats }: { seats: number | null }) {
  if (seats === null) return <span>잔여 확인 필요</span>;
  if (seats <= 0) {
    return (
      <span className="font-bold text-red-700">
        {seats === 0 ? "마감" : `초과 ${-seats}석`}
      </span>
    );
  }
  return (
    <span className={seats <= 3 ? "font-bold text-orange-800" : "text-blue-700"}>
      잔여 {seats}석
    </span>
  );
}

function formatDateTime(value?: string | null) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function statusClass(status: string) {
  switch (status) {
    case "대기":
      return `
        border-orange-300
        bg-orange-100
        text-orange-800
        shadow-sm
      `;

    case "확정":
      return `
        border-emerald-300
        bg-emerald-100
        text-emerald-800
        shadow-sm
      `;

    case "취소":
      return `
        border-red-300
        bg-red-100
        text-red-800
        shadow-sm
      `;
  }
}

function toDateInputValue(value?: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value.slice(0, 10);
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getDefaultDepartureRange() {
  return {
    from: toDateInputValue(new Date().toISOString()),
    to: "",
  };
}

function formatPhoneNumber(phone?: string | null) {
  if (!phone) return "-";

  const numbers = phone.replace(/\D/g, "");

  if (numbers.length === 11) {
    return numbers.replace(/(\d{3})(\d{4})(\d{4})/, "$1-$2-$3");
  }

  if (numbers.length === 10) {
    return numbers.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3");
  }

  return phone;
}

function getRosterProgress(reservation: Reservation) {
  const expectedCount = Math.max(
    0,
    Number((reservation as any).people_count) || 0,
  );

  const people = reservation.people ?? reservation.reservation_people ?? [];

  const completedCount = people.filter((person) => {
    const name = person.name?.trim() ?? "";

    if (!name) return false;

    if (/^예약자\s*\d+$/i.test(name)) {
      return false;
    }

    return true;
  }).length;

  const missingCount = Math.max(0, expectedCount - completedCount);

  return {
    expectedCount,
    completedCount,
    missingCount,
    isComplete: expectedCount > 0 && missingCount === 0,
  };
}

// 예약관리 상품별 배경색
function getProductBackground(
  productName: string,
  registeredProducts: Product[],
) {
  const name = productName.trim();

  // 관리자에 등록되지 않은 기타 상품
  const isRegistered = registeredProducts.some(
    (product) => product.title.trim() === name,
  );

  if (!isRegistered) {
    return "#F3F4F6";
  }

  // 등록 상품별 고정 색상
  if (name.includes("장가계")) return "#E8F7ED";

  if (name.includes("샤먼") || name.includes("하문"))
    return "#E8F3FF";

  if (name.includes("백두산")) return "#F1EBFF";

  if (name.includes("계림")) return "#FFF6DA";

  if (name.includes("푸꾸옥")) return "#FFF0E5";

  if (name.includes("상해") || name.includes("상하이"))
    return "#FFEAF2";

  // 그 외 등록 상품은 상품명 기준으로 색상 고정
  let hash = 0;

  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }

  const colors = [
    "#E7F6F5",
    "#F8EDFF",
    "#FFF4E6",
    "#EAF4FF",
    "#F1F7E5",
    "#FFF0F5",
  ];

  return colors[hash % colors.length];
}

// 같은 날짜에 여러 상품이 있는 경우 처리
// 출발일별 상품 색상 자동 분할
function getDepartureBackground(
  productNames: string[],
  registeredProducts: Product[],
) {
  const colors = [
    ...new Set(
      productNames.map((name) =>
        getProductBackground(name, registeredProducts),
      ),
    ),
  ];

  // 상품이 없는 경우
  if (colors.length === 0) {
    return "#F8FAFC";
  }

  // 한 가지 색상이라면 전체 배경 적용
  if (colors.length === 1) {
    return colors[0];
  }

  // 여러 색상이라면 동일한 너비로 자동 분할
  const step = 100 / colors.length;

  const stops = colors
    .map((color, index) => {
      const start = index * step;
      const end = (index + 1) * step;

      return `${color} ${start}%, ${color} ${end}%`;
    })
    .join(", ");

  return `linear-gradient(to right, ${stops})`;
}

function ReservationsContent() {
  const [list, setList] = useState<Reservation[]>([]);
  const [paymentStatusMap, setPaymentStatusMap] = useState<
  Record<string, string>
>({});

const [paymentStatusLoading, setPaymentStatusLoading] = useState(true);
const [paymentStatusError, setPaymentStatusError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [selectedProductFilter, setProductFilter] = useState("전체");
  const [summaryDepartures, setSummaryDepartures] = useState<SeatDeparture[]>([]);
  const courseByDeparture = useMemo(() => {
    const courses = new Map<string, string>();
    for (const departure of summaryDepartures) {
      const course = departure.course?.trim();
      if (course && course !== "정산용") courses.set(String(departure.id), course);
    }
    return courses;
  }, [summaryDepartures]);
  const defaultDepartureRange = getDefaultDepartureRange();

  const [departureFrom, setDepartureFrom] = useState(
    defaultDepartureRange.from,
  );
  const [departureTo, setDepartureTo] = useState(defaultDepartureRange.to);
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [page, setPage] = useState(1);
  const [closedDepartureDates, setClosedDepartureDates] = useState<string[]>([]);

  const router = useRouter();
  const searchParams = useSearchParams();
  const reservationId = searchParams.get("id");

  const [selected, setSelected] = useState<Reservation | null>(null);

  const [personSearch, setPersonSearch] = useState("");

  const [insuranceDone, setInsuranceDone] = useState(false);
  const [savingInsurance, setSavingInsurance] = useState(false);
  const [invoiceDone, setInvoiceDone] = useState(false);
  const { status: requestStatus, refresh: refreshRequestStatus } = useDispatchRequestStatus(selected?.id);
  const requestDone = requestStatus === "done";

  const [openPersonId, setOpenPersonId] = useState<string | null>(null);
  const [previewPassport, setPreviewPassport] = useState<string | null>(null);
  const [failedPassportPreview, setFailedPassportPreview] = useState<string | null>(null);
  const [passportUploading, setPassportUploading] = useState(false);
  const [bulkPassportUploading, setBulkPassportUploading] = useState(false);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [memoDraft, setMemoDraft] = useState("");
  const [messageDraft, setMessageDraft] = useState("");
  const [isEditingMessage, setIsEditingMessage] = useState(false);
  const [savingMessage, setSavingMessage] = useState(false);
  const [showPersonForm, setShowPersonForm] = useState(false);
  const [showBulkPersonForm, setShowBulkPersonForm] = useState(false);
  const [bulkPersonCount, setBulkPersonCount] = useState("");


const [bulkDeleteIds, setBulkDeleteIds] = useState<string[]>([]);

const bulkReduction = useMemo(() => {
  const people = selected?.people ?? [];

  const { customers, temporaryPeople } =
    getBulkReductionCandidates(people);

  const targetCount =
    bulkPersonCount.trim() === "" ? NaN : Number(bulkPersonCount);

  const reduceCount =
    Number.isInteger(targetCount) && targetCount >= 1
      ? Math.max(0, customers.length - targetCount)
      : 0;

  return {
    currentCount: customers.length,
    reduceCount,
    temporaryPeople,
  };
}, [selected?.people, bulkPersonCount]);

  const [editPerson, setEditPerson] = useState<ReservationPeople | null>(null);
  const [savingPerson, setSavingPerson] = useState(false);
  const [deletingPersonId, setDeletingPersonId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newReservation, setNewReservation] = useState({
    name: "",
    phone: "",
    mobile: "",
    product: "",
    departure_id: "",
    departure_date: "",
    status: "대기",
    message: "",
    people_count: "1",
  });
  const [isCustomProduct, setIsCustomProduct] = useState(false);
  const [customProductName, setCustomProductName] = useState("");

  const [travelDocumentModal, setTravelDocumentModal] = useState<
    "entry" | "qcode" | null
  >(null);
  const [travelDocumentUploading, setTravelDocumentUploading] = useState(false);

  const [useSeatPool, setUseSeatPool] = useState(false);
  const [seatProductId, setSeatProductId] = useState("");
  const [seatDepartures, setSeatDepartures] = useState<any[]>([]);
  const [seatDepartureId, setSeatDepartureId] = useState("");

  const [products, setProducts] = useState<Product[]>([]);
  const [departures, setDepartures] = useState<Departure[]>([]);

  const [partners, setPartners] = useState<Partner[]>([]);

  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [transferDepartures, setTransferDepartures] = useState<Departure[]>([]);
  const [targetTransferId, setTargetTransferId] = useState("");
  const [loadingTransfer, setLoadingTransfer] = useState(false);

  async function openTransfer() {
    if (!selected) return;

    const currentProduct = products.find((p) => p.title === selected.product);

    if (!currentProduct) {
      alert("등록된 상품 정보를 확인할 수 없습니다.");
      return;
    }

    setLoadingTransfer(true);
    setTargetTransferId("");

    try {
      const { data, error } = await supabase
        .from("departures")
        .select("id, product_id, departure_date, course, variant, price")
        .eq("product_id", currentProduct.id)
        .neq("id", selected.departure_id)
        .order("departure_date");

      if (error) throw error;

      setTransferDepartures(data ?? []);
      setShowTransfer(true);
    } catch (error) {
      console.error("TRANSFER DEPARTURES ERROR", error);
      alert("이동할 출발일을 조회하지 못했습니다.");
    } finally {
      setLoadingTransfer(false);
    }
  }

  async function handleTransferValidation() {
    if (!selected || !targetTransferId || loadingTransfer) return;

    setLoadingTransfer(true);

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        alert("관리자 로그인을 다시 확인해주세요.");
        return;
      }

      const response = await fetch("/api/admin/reservations/transfer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          reservationId: selected.id,
          targetDepartureId: targetTransferId,
          mode: "validate",
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "예약 이동 사전 검증에 실패했습니다.");
      }

      const checks = result.checks;
      const linked = result.linkedData;

      alert(
        [
          "✅ 예약 이동 사전 검증 완료",
          "",
          `기존 출발일: ${result.current.departureDate}`,
          `변경 출발일: ${result.target.departureDate}`,
          "",
          `이동 인원: ${checks.movingPeople}명 (인솔자 포함)`,
          `현재 대상 모객: ${checks.existingPeople}명`,
          `이동 후 모객: ${checks.projectedPeopleCount}명`,
          `이동 후 잔여 좌석: ${checks.targetRemainingAfter ?? "미확인"}석`,
          "",
          `연결 객실: ${linked.linkedRoomCount}개`,
          `공유 객실: ${checks.sharedRooms}개`,
          "",
          "※ 실제 예약은 이동하지 않았습니다.",
        ].join("\n"),
      );
    } catch (error) {
      console.error("TRANSFER VALIDATION ERROR", error);

      alert(
        error instanceof Error
          ? error.message
          : "예약 이동 검증 중 오류가 발생했습니다.",
      );
    } finally {
      setLoadingTransfer(false);
    }
  }
  async function handleTransferExecute() {
    if (!selected || !targetTransferId || loadingTransfer) return;

    const target = transferDepartures.find((d) => d.id === targetTransferId);

    if (!target) {
      alert("이동할 출발일을 다시 선택해주세요.");
      return;
    }

    setLoadingTransfer(true);

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error("관리자 로그인을 다시 확인해주세요.");
      }

      const requestTransfer = async (mode: "validate" | "execute") => {
        const response = await fetch("/api/admin/reservations/transfer", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            reservationId: selected.id,
            targetDepartureId: targetTransferId,
            mode,
          }),
        });

        const result = await response.json();

        if (!response.ok || result.success !== true) {
          throw new Error(result.error || "예약 이동 처리에 실패했습니다.");
        }

        return result;
      };

      // 1. 실제 이동 전에 좌석현황 조회
      const validation = await requestTransfer("validate");

      const checks = validation.checks;

      if (!checks.sameProduct) {
        throw new Error("동일한 상품의 출발일로만 이동할 수 있습니다.");
      }

      if (checks.sharedSeatMismatch) {
        throw new Error("공유 출발일의 좌석 설정이 일치하지 않습니다.");
      }

      if (checks.sharedRooms > 0) {
        throw new Error(
          "다른 예약과 공유 중인 객실이 있어 이동할 수 없습니다.",
        );
      }

      // 2. 좌석 초과 수량 계산
      const remaining = checks.targetRemainingAfter;

      const excessSeats =
        typeof remaining === "number" ? Math.max(0, -remaining) : null;

      const seatWarning =
        excessSeats === null
          ? "⚠️ 대상 출발일의 좌석 수를 확인할 수 없습니다."
          : excessSeats > 0
            ? `⚠️ 이동 후 ${excessSeats}석이 초과됩니다.\n부족한 좌석은 별도로 확보해야 합니다.`
            : "✅ 이동 후 좌석 초과 없음";

      // 3. 최종 확인
      const confirmed = window.confirm(
        [
          "예약을 실제로 이동하시겠습니까?",
          "",
          `예약자: ${selected.name}`,
          `상품: ${selected.product}`,
          `기존 출발일: ${selected.departure_date}`,
          `변경 출발일: ${target.departure_date}`,
          `변경 코스: ${target.course}`,
          "",
          `이동 인원: ${checks.movingPeople}명`,
          seatWarning,
          "",
          "확인하면 실제 예약 정보가 변경됩니다.",
        ].join("\n"),
      );

      if (!confirmed) return;

      // 4. 실제 예약 이동 실행
      const result = await requestTransfer("execute");

      setShowTransfer(false);
      setTargetTransferId("");
      setSelected(null);

      await loadReservations();

      alert("예약 이동이 완료되었습니다.");
    } catch (error) {
      console.error("TRANSFER EXECUTE ERROR", error);

      alert(
        error instanceof Error
          ? error.message
          : "예약 이동 중 오류가 발생했습니다.",
      );
    } finally {
      setLoadingTransfer(false);
    }
  }
  const selectedProduct = useMemo(() => {
    if (!selected) return null;

    return (
      products.find((product) => product.title === selected.product) ?? null
    );
  }, [selected, products]);

  const activeTravelDocumentFile =
    travelDocumentModal === "entry"
      ? selected?.entry_declaration_file
      : travelDocumentModal === "qcode"
        ? selected?.qcode_file
        : null;

  const [itineraryFile, setItineraryFile] = useState<File | null>(null);

  const [showContractModal, setShowContractModal] = useState(false);

  const [personDraft, setPersonDraft] = useState({
    name: "",

    passport_name: "",
    passport_last_name: "",
    passport_first_name: "",
    passport_number: "",

    passport_birth: "",
    passport_issue: "",
    passport_expiry: "",

    passport_sex: "",
    passport_nationality: "KOR",
  });
  const [isManualDeparture, setIsManualDeparture] = useState(false);
  const [isEditingCustomer, setIsEditingCustomer] = useState(false);
  const [editCustomerName, setEditCustomerName] = useState("");
  const [editCustomerPhone, setEditCustomerPhone] = useState("");
  const [editCustomerMobile, setEditCustomerMobile] = useState("");

  useEffect(() => {
    void loadReservations();
    void loadProducts();
    void loadPartners();
  }, []);

  useEffect(() => {
    if (!reservationId || list.length === 0) return;

    const reservation = list.find((item) => item.id === reservationId);

    if (!reservation) return;

    void openDetail(reservation);

    const params = new URLSearchParams(searchParams.toString());
    params.delete("id");

    const query = params.toString();

    router.replace(`${window.location.pathname}${query ? `?${query}` : ""}`, {
      scroll: false,
    });
  }, [reservationId, list, router, searchParams]);

  function closeDetail() {
    setEditPerson(null);
    setSelected(null);
    setShowPersonForm(false);

    const params = new URLSearchParams(searchParams.toString());
    params.delete("id");

    const query = params.toString();

    router.replace(query ? `?${query}` : "?", {
      scroll: false,
    });
  }

  async function uploadPersonPassport(person: ReservationPeople, file: File) {
    if (!selected || bulkPassportUploading) return;

    setPassportUploading(true);
    const fileExt = file.name.split(".").pop() || "jpg";

    const filePath = `reservation-people/${person.id}-${Date.now()}.${fileExt}`;
    const { error: uploadError } = await supabase.storage
      .from("passports")
      .upload(filePath, file, {
        upsert: true,
      });

    if (uploadError) {
      console.error(uploadError);
      alert("여권 업로드 실패");
      setPassportUploading(false);
      return;
    }
    const { error: updateError } = await supabase
      .from("reservation_people")
      .update({
        passport_image: filePath,
      })
      .eq("id", person.id);

    if (updateError) {
      console.error(updateError);
      alert("DB 저장 실패");
      setPassportUploading(false);
      return;
    }
    setPassportUploading(false);

    await loadPeople(selected.id);

    alert("여권이 등록되었습니다.");
  }
  async function uploadBulkPassports(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).sort((a, b) =>
      a.name.localeCompare(b.name, "ko", { numeric: true }));
    event.target.value = "";
    if (!selected || !files.length || bulkPassportUploading || passportUploading || savingPerson) return;
    if (files.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      alert("JPG, PNG, WEBP 사진만 선택해 주세요.");
      return;
    }

    const reservationId = selected.id;
    let completed = 0;
    setBulkPassportUploading(true);
    try {
      // 화면에 남은 목록 대신 최신 빈자리를 확인합니다.
      const { data, error } = await supabase.from("reservation_people")
        .select("*").eq("reservation_id", reservationId)
        .order("sort_order", { ascending: true }).order("id", { ascending: true });
      if (error) throw error;
      const candidates = (data ?? []).filter((person: ReservationPeople) =>
        (person.is_guide || isTemporaryPersonName(person)) && !hasPassportData(person));
      if (files.length > candidates.length) {
        alert(`등록할 사진은 ${files.length}장, 빈 예약자는 ${candidates.length}명입니다. 사진 수를 줄이거나 인원을 먼저 추가해 주세요.`);
        return;
      }

      for (const [index, file] of files.entries()) {
        const person = candidates[index];
        const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        const filePath = `reservation-people/${person.id}-${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("passports")
          .upload(filePath, file, { upsert: false });
        if (uploadError) throw uploadError;

        {
          let query = supabase.from("reservation_people").update({ passport_image: filePath })
            .eq("id", person.id).eq("reservation_id", reservationId).eq("name", person.name);
          // 업로드 도중 다른 창에서 등록/수정한 예약자는 덮어쓰지 않습니다.
          const fields = ["passport_image", "passport_name", "passport_last_name", "passport_first_name",
            "passport_number", "passport_birth", "passport_issue", "passport_expiry", "passport_sex",
            "passport_nationality", "is_guide"] as const;
          for (const field of fields) {
            query = person[field] == null ? query.is(field, null) : query.eq(field, person[field]);
          }
          const { data: saved, error: saveError } = await query.select("id").maybeSingle();
          if (saveError) throw saveError;
          if (!saved) {
            await supabase.storage.from("passports").remove([filePath]);
            throw new Error("예약자 정보가 변경되어 등록을 멈췄습니다.");
          }
        }
        completed++;
      }
      alert(`여권 사진 ${completed}장이 파일명 순서대로 등록되었습니다. 수정창에서 정보를 입력해 주세요.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "사진 등록에 실패했습니다.";
      alert(`${completed}장 등록 후 중단됐습니다.\n${message}\n중단된 파일: ${files[completed]?.name ?? "-"}\n등록된 사진을 확인하고 남은 파일만 다시 선택해 주세요.`);
    } finally {
      setBulkPassportUploading(false);
      const people = await loadPeople(reservationId);
      setEditPerson((current) => {
        if (!current || current.reservation_id !== reservationId) return current;
        const updated = people?.find((person) => person.id === current.id);
        return updated ? { ...current, passport_image: updated.passport_image } : current;
      });
    }
  }
  async function savePerson() {
    if (!selected) return;

    if (!personDraft.name.trim()) {
      alert("이름을 입력해주세요.");
      return;
    }

    const { data, error } = await supabase
      .from("reservation_people")
      .insert({
        reservation_id: selected.id,
        name: personDraft.name,

        sort_order: selected.people?.length || 0,

        passport_name:
          `${personDraft.passport_last_name} ${personDraft.passport_first_name}`.trim() ||
          null,

        passport_last_name: personDraft.passport_last_name || null,
        passport_first_name: personDraft.passport_first_name || null,

        passport_number: personDraft.passport_number || null,

        passport_birth: personDraft.passport_birth || null,
        passport_issue: personDraft.passport_issue || null,
        passport_expiry: personDraft.passport_expiry || null,

        passport_sex: personDraft.passport_sex || null,
        passport_nationality: personDraft.passport_nationality || null,
      })
      .select()
      .single();

    if (error) {
      console.error("SAVE PERSON ERROR", error);
      alert(error.message);
      return;
    }

    alert("예약자가 추가되었습니다.");

    setShowPersonForm(false);
    // 실제 고객 인원 다시 계산
    const { count, error: countError } = await supabase
      .from("reservation_people")
      .select("id", { count: "exact", head: true })
      .eq("reservation_id", selected.id)
      .eq("is_guide", false);

    if (countError || count === null) {
      console.error("PERSON COUNT ERROR", countError);
      alert("예약자는 추가됐지만 인원 동기화에 실패했습니다.");
      return;
    }

    // 예약 기본 인원 동기화
    const { error: syncError } = await supabase
      .from("reservations")
      .update({ people_count: count })
      .eq("id", selected.id);

    if (syncError) {
      console.error("PEOPLE COUNT SYNC ERROR", syncError);
      alert("예약자는 추가됐지만 총인원 동기화에 실패했습니다.");
      return;
    }

    // 예약 상세와 메인 목록 갱신
    await loadPeople(selected.id);
    await loadReservations();
    setPersonDraft({
      name: "",

      passport_name: "",
      passport_last_name: "",
      passport_first_name: "",
      passport_number: "",

      passport_birth: "",
      passport_issue: "",
      passport_expiry: "",

      passport_sex: "",
      passport_nationality: "KOR",
    });
  }

  
function isTemporaryPersonName(person: ReservationPeople) {
  return /^예약자\s*\d+$/i.test(person.name.trim());
}

function hasPassportData(person: ReservationPeople) {
  return Boolean(
        person.passport_image ||
        person.passport_name ||
        person.passport_last_name ||
        person.passport_first_name ||
        person.passport_number ||
        person.passport_birth ||
        person.passport_issue ||
        person.passport_expiry ||
        person.passport_sex ||
        (
          person.passport_nationality &&
          person.passport_nationality.toUpperCase() !== "KOR"
        ),
  );
}

function getBulkReductionCandidates(people: ReservationPeople[]) {
  const customers = people.filter((person) => !person.is_guide);
  const temporaryPeople = customers
    .filter((person) => isTemporaryPersonName(person) && !hasPassportData(person))
    .sort((a, b) => b.sort_order - a.sort_order);

  return {
    customers,
    temporaryPeople,
  };
}


  async function saveBulkPeople() {
    if (!selected) return;

    
const targetCount = Number(bulkPersonCount);

// 인원 맞추기 기준은 일반 고객 수
const currentCount =
  selected.people?.filter((person) => !person.is_guide).length ?? 0;

// 인솔자를 포함한 실제 명단 수 (신규 명단 순번용)
const currentTotalCount = selected.people?.length ?? 0;


    
if (!Number.isInteger(targetCount) || targetCount < 1) {
  alert("총 예약인원은 1명 이상의 정수로 입력해주세요.");
  return;
}

const customers = (selected.people ?? []).filter(
  (person) => !person.is_guide,
);

const customerCount = customers.length;

if (targetCount < customerCount) {
  const reductionCount = customerCount - targetCount;

  const validIds = new Set(customers.map((person) => person.id));

  const selectedIds = [...new Set(bulkDeleteIds)];

  if (
    selectedIds.length !== reductionCount ||
    selectedIds.some((id) => !validIds.has(id))
  ) {
    alert(
      `감축할 고객 ${reductionCount}명을 정확히 선택해주세요.`,
    );
    return;
  }

  
try {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError || !session?.access_token) {
    alert("관리자 로그인을 다시 확인해주세요.");
    return;
  }

  const response = await fetch(
    "/api/admin/reservations/bulk-people",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
  reservationId: selected.id,
  targetCount,
  deleteIds: selectedIds,
  mode: "validate",
}),
    },
  );

  const result = await response.json();

  if (!response.ok || result.success !== true) {
    throw new Error(
      result.error || "인원 감축 검증에 실패했습니다.",
    );
  }

  
const confirmed = window.confirm(
  `인원 감축 사전 검증 완료\n\n` +
  `현재 고객: ${result.currentCount}명\n` +
  `변경 인원: ${result.targetCount}명\n` +
  `삭제 대상: ${result.reductionCount}명\n\n` +
  `선택한 임시 예약자를 실제 삭제하시겠습니까?\n` +
  `삭제 후 복구할 수 없습니다.`
);

if (!confirmed) return;

const executeResponse = await fetch(
  "/api/admin/reservations/bulk-people",
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      reservationId: selected.id,
      targetCount,
      deleteIds: selectedIds,
      mode: "execute",
    }),
  },
);

const executed = await executeResponse.json();

if (!executeResponse.ok || executed.success !== true) {
  throw new Error(
    executed.error || "인원 감축 실행에 실패했습니다.",
  );
}

await loadPeople(selected.id);
await loadReservations();

setBulkDeleteIds([]);
setBulkPersonCount("");
setShowBulkPersonForm(false);

alert(
  `인원 감축 완료!\n` +
  `${executed.deletedCount}명 삭제\n` +
  `남은 고객 ${executed.customerCount}명\n` +
  `인솔자 ${executed.guideCount}명\n` +
  `전체 ${executed.totalPassengerCount}명`
);

} catch (error) {
  console.error("BULK PEOPLE VALIDATION ERROR", error);

  alert(
    error instanceof Error
      ? error.message
      : "인원 감축 검증 중 오류가 발생했습니다.",
  );
}

return;

}


    if (targetCount <= currentCount) {
      alert(`현재 이미 ${currentCount}명이 등록되어 있습니다.`);
      return;
    }

    const addCount = targetCount - currentCount;

    const newPeople = Array.from({ length: addCount }, (_, index) => ({
      reservation_id: selected.id,
      name: `예약자 ${currentTotalCount + index + 1}`,
sort_order: currentTotalCount + index,

      passport_name: null,
      passport_last_name: null,
      passport_first_name: null,
      passport_number: null,
      passport_birth: null,
      passport_issue: null,
      passport_expiry: null,
      passport_sex: null,
      passport_nationality: null,
    }));

    const { error } = await supabase
      .from("reservation_people")
      .insert(newPeople);

    if (error) {
      console.error("BULK PERSON ERROR", error);
      alert(error.message);
      return;
    }

    // 실제 예약자 명단에서 고객 인원 확인
    const { count, error: countError } = await supabase
      .from("reservation_people")
      .select("id", { count: "exact", head: true })
      .eq("reservation_id", selected.id);

    if (countError || count === null) {
      console.error("PERSON COUNT ERROR", countError);
      alert("예약자는 추가됐지만 인원 동기화에 실패했습니다.");
      await loadPeople(selected.id);
      return;
    }

    // 예약 기본 인원 자동 동기화
    const { error: syncError } = await supabase
      .from("reservations")
      .update({ people_count: count })
      .eq("id", selected.id);

    if (syncError) {
      console.error("PEOPLE COUNT SYNC ERROR", syncError);
      alert("예약자는 추가됐지만 총인원 저장에 실패했습니다.");
      await loadPeople(selected.id);
      return;
    }

    // 상세 및 메인 목록 새로고침
    await loadPeople(selected.id);
    await loadReservations();

    setShowBulkPersonForm(false);
    setBulkPersonCount("");

    alert(
      `총 ${targetCount}명으로 맞췄습니다.\n${addCount}명이 추가되었습니다.`,
    );
  }
  async function deletePerson(personId: string) {
    const { data: personData, error: personError } = await supabase
      .from("reservation_people")
      .select("name, passport_image")
      .eq("id", personId)
      .single();

    if (personError) {
      console.error("PERSON LOAD ERROR", personError);
      alert(personError.message);
      return;
    }

    const ok = confirm(
      `${personData?.name || "선택한 예약자"} 예약자를 삭제하시겠습니까?\n\n삭제 후 복구할 수 없습니다.`,
    );

    if (!ok) return;

    if (personData?.passport_image) {
      const { data, error } = await supabase.storage
        .from("passports")
        .remove([personData.passport_image]);

      console.log("DELETE STORAGE", data, error);
    }

    const { error } = await supabase
      .from("reservation_people")
      .delete()
      .eq("id", personId);

    if (error) {
      console.error("DELETE PERSON ERROR", error);
      alert(error.message);
      return;
    }

    if (selected) {
      // 실제 고객 인원 다시 계산
      const { count, error: countError } = await supabase
        .from("reservation_people")
        .select("id", { count: "exact", head: true })
        .eq("reservation_id", selected.id)
        .eq("is_guide", false);

      if (countError || count === null) {
        console.error("DELETE PERSON COUNT ERROR", countError);
        alert("예약자는 삭제됐지만 인원 확인에 실패했습니다.");
        await loadPeople(selected.id);
        return;
      }

      // 예약 기본 인원 동기화
      const { error: syncError } = await supabase
        .from("reservations")
        .update({ people_count: count })
        .eq("id", selected.id);

      if (syncError) {
        console.error("DELETE PEOPLE COUNT SYNC ERROR", syncError);
        alert("예약자는 삭제됐지만 총인원 동기화에 실패했습니다.");
        await loadPeople(selected.id);
        return;
      }

      // 예약 상세와 메인 목록 갱신
      await loadPeople(selected.id);
      await loadReservations();
    }
  }
  async function updatePerson(openNext = false) {
    if (!editPerson || savingPerson) return;

    setSavingPerson(true);
    try {

      const { data, error } = await supabase
        .from("reservation_people")
        .update({
          name: editPerson.name,

          passport_name:
            `${editPerson.passport_last_name || ""} ${
              editPerson.passport_first_name || ""
            }`.trim() ||
            editPerson.passport_name ||
            null,
          passport_last_name: editPerson.passport_last_name || null,
          passport_first_name: editPerson.passport_first_name || null,

          passport_number: editPerson.passport_number || null,

          passport_birth: editPerson.passport_birth || null,
          passport_issue: editPerson.passport_issue || null,
          passport_expiry: editPerson.passport_expiry || null,

          passport_sex: editPerson.passport_sex || null,
          passport_nationality: editPerson.passport_nationality || null,

          is_guide: editPerson.is_guide ?? false,
        })
        .eq("id", editPerson.id)
        .select()
        .single();

      if (error) {
        console.error("UPDATE PERSON ERROR", error);
        alert(error.message);
        return;
      }

      const people = selected ? await loadPeople(selected.id) : undefined;

      if (openNext) {
        if (!people) {
          alert("저장은 완료됐지만 예약자 목록을 불러오지 못했습니다. 다시 확인해 주세요.");
          return;
        }
        const currentIndex = people.findIndex((person) => person.id === editPerson.id);
        if (currentIndex < 0) {
          alert("저장은 완료됐지만 현재 예약자를 목록에서 찾지 못했습니다.");
          return;
        }
        const nextPerson = people[currentIndex + 1];
        if (nextPerson) {
          setPersonSearch("");
          setOpenPersonId(nextPerson.id);
          setEditPerson(nextPerson);
          return;
        }
        setEditPerson(null);
        alert("마지막 예약자까지 저장했습니다.");
        return;
      }

      setEditPerson(null);

      alert("예약자가 수정되었습니다.");
    } catch (error) {
      console.error("UPDATE PERSON ERROR", error);
      alert("예약자 저장 중 오류가 발생했습니다. 입력 내용을 확인한 뒤 다시 시도해 주세요.");
    } finally {
      setSavingPerson(false);
    }
  }

  async function makePrimaryPerson(person: any) {
    if (!selected || !selected.people) return;

    // 현재 예약자들을 정렬
    const people = [...selected.people].sort(
      (a: any, b: any) => (a.sort_order ?? 999) - (b.sort_order ?? 999),
    );

    // 선택한 사람을 맨 앞으로 이동
    const reordered = [
      person,
      ...people.filter((p: any) => p.id !== person.id),
    ];

    // 순서를 0,1,2,3...으로 다시 저장
    for (let i = 0; i < reordered.length; i++) {
      const { error } = await supabase
        .from("reservation_people")
        .update({ sort_order: i })
        .eq("id", reordered[i].id);
      if (error) {
        console.error(error);
        alert(error.message);
        return;
      }
    }
    await supabase
      .from("reservations")
      .update({
        name: person.name,
      })
      .eq("id", selected.id);
    await loadPeople(selected.id);
    await loadReservations();

    alert("대표예약자가 변경되었습니다.");
  }
  async function movePersonUp(person: any) {
    if (!selected?.people) return;

    const people = [...selected.people].sort(
      (a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999),
    );

    const currentIndex = people.findIndex((p) => p.id === person.id);

    if (currentIndex <= 1) return;

    const prev = people[currentIndex - 1];

    const currentOrder = person.sort_order ?? currentIndex;
    const prevOrder = prev.sort_order ?? currentIndex - 1;

    await supabase
      .from("reservation_people")
      .update({ sort_order: prevOrder })
      .eq("id", person.id);

    await supabase
      .from("reservation_people")
      .update({ sort_order: currentOrder })
      .eq("id", prev.id);

    await loadPeople(selected.id);
  }

  async function movePersonDown(person: any) {
    if (!selected?.people) return;

    const people = [...selected.people].sort(
      (a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999),
    );

    const currentIndex = people.findIndex((p) => p.id === person.id);
    if (currentIndex === 0) return;
    if (currentIndex >= people.length - 1) return;

    const next = people[currentIndex + 1];

    const currentOrder = person.sort_order ?? currentIndex;
    const nextOrder = next.sort_order ?? currentIndex + 1;

    await supabase
      .from("reservation_people")
      .update({ sort_order: nextOrder })
      .eq("id", person.id);

    await supabase
      .from("reservation_people")
      .update({ sort_order: currentOrder })
      .eq("id", next.id);

    await loadPeople(selected.id);
  }
  async function downloadExcel() {
    if (!selected?.people || selected.people.length === 0) {
      alert("등록된 예약자가 없습니다.");
      return;
    }

    const sheetData = [
      ["상품명", selected.product, "", "출발일", selected.departure_date],
      [
        "대표예약자",
        selected.name,
        "",
        "예약인원",
        `${selected.people.length}명`,
      ],
      [],
      [
        "순번",
        "한글이름",
        "영문이름",
        "성별",
        "생년월일",
        "여권번호",
        "국적",
        "발급일",
        "만료일",
      ],
    ];

    selected.people.forEach((person, index) => {
      sheetData.push([
        String(index + 1),
        person.name ?? "",
        person.passport_name ?? "",
        person.passport_sex ?? "",
        person.passport_birth ?? "",
        person.passport_number ?? "",
        person.passport_nationality ?? "",
        person.passport_issue ?? "",
        person.passport_expiry ?? "",
      ]);
    });

    const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
    worksheet["!cols"] = [
      { wch: 18 }, // 순번
      { wch: 28 }, // 이름
      { wch: 20 }, // 영문명
      { wch: 16 }, // 성별
      { wch: 18 }, // 생년월일
      { wch: 22 }, // 여권번호
      { wch: 18 }, // 국적
      { wch: 18 }, // 발급일
      { wch: 18 }, // 만료일
    ];
    worksheet["!rows"] = [
      { hpt: 24 }, // 상품명
      { hpt: 24 }, // 출발일
      { hpt: 24 }, // 대표예약자
      { hpt: 24 }, // 예약인원
      { hpt: 10 }, // 빈줄
      { hpt: 28 }, // 헤더
    ];

    Object.keys(worksheet).forEach((cell) => {
      if (!cell.startsWith("!")) {
        worksheet[cell].s = {
          alignment: {
            vertical: "center",
            horizontal: "center",
            wrapText: false,
          },
          border: {
            top: { style: "thin", color: { rgb: "CCCCCC" } },
            bottom: { style: "thin", color: { rgb: "CCCCCC" } },
            left: { style: "thin", color: { rgb: "CCCCCC" } },
            right: { style: "thin", color: { rgb: "CCCCCC" } },
          },
        };
      }
    });

    // 상단 정보 제목
    ["A1", "D1", "A2", "D2"].forEach((cell) => {
      if (worksheet[cell]) {
        worksheet[cell].s = {
          ...worksheet[cell].s,
          font: {
            bold: true,
            color: { rgb: "FFFFFF" },
          },
          fill: {
            fgColor: { rgb: "4F81BD" },
          },
        };
      }
    });

    // 상단 정보 내용
    ["B1", "E1", "B2", "E2"].forEach((cell) => {
      if (worksheet[cell]) {
        worksheet[cell].s = {
          ...worksheet[cell].s,
          font: {
            bold: true,
          },
          fill: {
            fgColor: { rgb: "EAF2F8" },
          },
        };
      }
    });

    // 예약자 명단 헤더 A4 ~ I4
    for (let i = 0; i < 9; i++) {
      const cell = XLSX.utils.encode_cell({
        r: 3,
        c: i,
      });

      if (worksheet[cell]) {
        worksheet[cell].s = {
          ...worksheet[cell].s,
          font: {
            bold: true,
            color: { rgb: "FFFFFF" },
          },
          fill: {
            fgColor: { rgb: "1F4E78" },
          },
          alignment: {
            vertical: "center",
            horizontal: "center",
            wrapText: false,
          },
        };
      }
    }

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, worksheet, "예약자명단");

    XLSX.writeFile(
      workbook,
      `${selected.product}_${selected.departure_date}_예약자명단.xlsx`,
    );
  }
  async function loadPeople(reservationId: string) {
    const { data, error } = await supabase
      .from("reservation_people")
      .select("*")
      .eq("reservation_id", reservationId)
      .order("sort_order", { ascending: true }).order("id", { ascending: true });

    if (error) {
      console.error("LOAD PEOPLE ERROR", error);
      return;
    }

    const people =
      (await Promise.all(
        (data || []).map(async (person) => {
          if (
            !person.passport_image ||
            person.passport_image.startsWith("http://") ||
            person.passport_image.startsWith("https://")
          ) {
            return person;
          }

          const { data: signedData, error: signedError } =
            await supabase.storage
              .from("passports")
              .createSignedUrl(person.passport_image, 60 * 60);

          if (signedError) {
            return person;
          }

          return {
            ...person,
            passport_image: signedData?.signedUrl || "",
          };
        }),
      )) || [];

    setSelected((prev) => {
      if (!prev || prev.id !== reservationId) return prev;

      return {
        ...prev,
        people,
      };
    });
    return people;
  }
  async function loadDeparturePrice(departureId: string) {
    const { data, error } = await supabase
      .from("departures")
      .select("price, variant")
      .eq("id", departureId)
      .single();

    if (error || !data) return;

    setSelected((prev) => {
      if (!prev || prev.departure_id !== departureId) return prev;

      return {
        ...prev,
        departure_price: data.price,
        departure_variant: data.variant,
      };
    });
  }
  async function loadProducts() {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("title");

    if (error) {
      console.error(error);
      return;
    }

    setProducts(data ?? []);
  }

  async function loadPartners() {
    const { data, error } = await supabase
      .from("partners")
      .select("id, name, phone, mobile")
      .eq("is_active", true)
      .order("name");

    if (error) {
      console.error("PARTNERS ERROR", error);
      return;
    }

    setPartners(data ?? []);
  }
  async function loadDepartures(productId: string) {
    console.log("선택된 productId:", productId);

    const { data, error } = await supabase
      .from("departures")
      .select("id, product_id, departure_date, course, variant, price")
      .eq("product_id", productId)
      .order("departure_date");

    console.log("departures:", data);
    console.log("RESERVATIONS ERROR:", error);

    if (error) {
      console.error(error);
      return;
    }

    setDepartures(data ?? []);
  }

  async function loadSeatDepartures(productId: string) {
    if (!productId) {
      setSeatDepartures([]);
      return;
    }

    const { data, error } = await supabase
      .from("departures")
      .select("*")
      .eq("product_id", productId)
      .order("departure_date", { ascending: true });

    if (error) {
      console.log("SEAT DEPARTURE ERROR >>>", error);
      return;
    }

    setSeatDepartures(data ?? []);
  }
  async function addReservation() {
    // 필수값 체크
    const customSeatPoolMissing =
      isCustomProduct && useSeatPool && !newReservation.departure_id;

    const normalDepartureMissing =
      !isCustomProduct && !isManualDeparture && !newReservation.departure_id;

    if (
      !newReservation.name ||
      (!newReservation.phone && !newReservation.mobile) ||
      !newReservation.product ||
      !newReservation.departure_date ||
      customSeatPoolMissing ||
      normalDepartureMissing
    ) {
      alert("필수 항목을 모두 입력해주세요.");
      return;
    }

    let resolvedDepartureId: string | null =
      newReservation.departure_id || null;

    // 기존 상품인데 목록에 없는 출발일을 직접 입력한 경우
    if (!isCustomProduct && isManualDeparture) {
      const selectedProduct = products.find(
        (product) => product.title === newReservation.product,
      );

      if (!selectedProduct) {
        alert("상품 정보를 찾을 수 없습니다.");
        return;
      }

      // 같은 상품 + 같은 날짜의 출발일이 이미 있는지 확인
      const { data: existingDepartures, error: findError } = await supabase
        .from("departures")
        .select("id")
        .eq("product_id", selectedProduct.id)
        .eq("departure_date", newReservation.departure_date)
        .limit(1);

      if (findError) {
        console.log("DEPARTURE FIND ERROR >>>", findError);
        alert(findError.message);
        return;
      }

      if (existingDepartures && existingDepartures.length > 0) {
        // 이미 있으면 기존 출발일 재사용
        resolvedDepartureId = String(existingDepartures[0].id);
      } else {
        // 없으면 정산용 출발일 자동 생성
        const { data: createdDeparture, error: departureError } = await supabase
          .from("departures")
          .insert({
            product_id: selectedProduct.id,
            departure_date: newReservation.departure_date,
            course: "정산용",
            variant: null,
            price: 0,
            price_note: "정산용",
            airline: "",
            seat: 0,
            status: "마감",
            is_special: false,
          })
          .select("id")
          .single();

        if (departureError) {
          console.log("DEPARTURE CREATE ERROR >>>", departureError);
          alert(departureError.message);
          return;
        }

        resolvedDepartureId = String(createdDeparture.id);
      }
    }

    const peopleCount = Math.max(1, Number(newReservation.people_count) || 1);

    const { data: createdReservation, error } = await supabase
      .from("reservations")
      .insert({
        name: newReservation.name,
        phone: newReservation.phone,
        mobile: newReservation.mobile || null,
        product: newReservation.product,
        departure_id: isCustomProduct
          ? useSeatPool
            ? resolvedDepartureId
            : null
          : resolvedDepartureId,
        departure_date: newReservation.departure_date,
        status: newReservation.status,
        message: newReservation.message,
        people_count: peopleCount,
      })
      .select("id")
      .single();

    if (error || !createdReservation) {
      console.log("RESERVATION INSERT ERROR >>>", error);
      alert(error?.message || "예약 등록에 실패했습니다.");
      return;
    }

    /* 예약인원만큼 예약자 명단 자동 생성 */
    const autoPeople = Array.from({ length: peopleCount }, (_, index) => ({
      reservation_id: createdReservation.id,
      name: `예약자 ${index + 1}`,
      sort_order: index,

      passport_name: null,
      passport_last_name: null,
      passport_first_name: null,
      passport_number: null,
      passport_birth: null,
      passport_issue: null,
      passport_expiry: null,
      passport_sex: null,
      passport_nationality: "KOR",

      is_guide: false,
    }));

    const { error: peopleError } = await supabase
      .from("reservation_people")
      .insert(autoPeople);

    if (peopleError) {
      console.error("AUTO PEOPLE INSERT ERROR >>>", peopleError);

      // 명단 생성 실패 시 방금 생성한 예약도 되돌림
      await supabase
        .from("reservations")
        .delete()
        .eq("id", createdReservation.id);

      alert(
        "예약자 명단 자동 생성에 실패하여 예약 등록을 취소했습니다.\n다시 시도해주세요.",
      );

      return;
    }

    alert("예약이 등록되었습니다.");

    setIsAddModalOpen(false);

    setNewReservation({
      name: "",
      phone: "",
      mobile: "",
      product: "",
      departure_id: "",
      departure_date: "",
      status: "대기",
      message: "",
      people_count: "1",
    });

    setDepartures([]);

    setIsCustomProduct(false);
    setCustomProductName("");

    setUseSeatPool(false);
    setSeatProductId("");
    setSeatDepartures([]);
    setSeatDepartureId("");

    await loadReservations();
  }
  async function loadPaymentStatuses(reservationIds: string[]) {
  setPaymentStatusLoading(true);
  setPaymentStatusError(false);

  try {
    const statusMap: Record<string, string> = {};
    const priority: Record<string, number> = {
      "기타": 1,
      "계약금": 2,
      "중도금": 3,
      "잔금": 4,
      "정산완료": 5,
    };

    for (let i = 0; i < reservationIds.length; i += 100) {
      const ids = reservationIds.slice(i, i + 100);
      const { data: completedSettlements, error: settlementError } =
  await supabase
    .from("reservation_settlements")
    .select("reservation_id")
    .in("reservation_id", ids)
    .eq("is_completed", true);

if (settlementError) throw settlementError;

for (const settlement of completedSettlements ?? []) {
  statusMap[String(settlement.reservation_id)] = "정산완료";
}

      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase
          .from("reservation_payments")
          .select("reservation_id,payment_type,amount")
          .in("reservation_id", ids)
          .order("id", { ascending: true })
          .range(offset, offset + 499);

        if (error) throw error;

        for (const payment of data ?? []) {
          if (!(Number(payment.amount) > 0)) continue;

          const id = String(payment.reservation_id);
          const type = payment.payment_type || "기타";
          const current = statusMap[id];

          if (
            !current ||
            (priority[type] || 1) > (priority[current] || 1)
          ) {
            statusMap[id] = type;
          }
        }

        if ((data?.length ?? 0) < 500) break;
      }
    }

    setPaymentStatusMap(statusMap);
  } catch (error) {
    console.error("PAYMENT STATUS ERROR", error);
    setPaymentStatusMap({});
    setPaymentStatusError(true);
  } finally {
    setPaymentStatusLoading(false);
  }
}
  async function loadReservations() {
    setLoading(true);

    try {
      // 1. 예약 목록 먼저 조회
      const reservationData: any[] = [];

for (let from = 0; ; from += 1000) {
  const { data, error } = await supabase
    .from("reservations")
    .select("*")
    .order("departure_date", { ascending: true })
    .order("id", { ascending: true })
    .range(from, from + 999);

  if (error) {
    console.error("RESERVATIONS ERROR", error);
    alert(error.message);
    setList([]);
    return;
  }

  reservationData.push(...(data ?? []));

  if (!data || data.length < 1000) break;
}

      const reservations = reservationData ?? [];

      const reservationIds = reservations.map((item: any) => item.id);

      let peopleData: any[] = [];

      if (reservationIds.length > 0) {
        for (let offset = 0; ; offset += 1000) {
          const { data, error: peopleError } = await supabase
            .from("reservation_people")
            .select("id, reservation_id, name, sort_order, is_guide")
            .in("reservation_id", reservationIds)
            .order("id")
            .range(offset, offset + 999);

          if (peopleError) {
            console.error("RESERVATION PEOPLE ERROR", peopleError);
            throw peopleError;
          } else {
            peopleData.push(...(data ?? []));
          }
          if (!data || data.length < 1000) break;
        }
      }

      // 2. 예약에 연결된 departure_id만 모음
      const departureIds = Array.from(
        new Set(
          reservations.map((item: any) => item.departure_id).filter(Boolean),
        ),
      );

      const departureProductMap = new Map<string, string>();
      const departureUsageMap = new Map<string, "pool" | "separate">();
      const seatSummaryData: SeatDeparture[] = [];

      // 3. 연결된 출발일이 있으면 원상품 조회
      if (departureIds.length > 0) {
        for (let offset = 0; ; offset += 1000) {
          const { data: departureData, error: departureError } = await supabase
            .from("departures")
            .select(
              `
            id,
            course,
            product_id,
            departure_date,
            seat,
            products (
              title
            )
          `,
            )
            .order("id")
            .range(offset, offset + 999);

          if (departureError) {
            console.error("DEPARTURES ERROR", departureError);
            throw departureError;
          } else {
            (departureData ?? []).forEach((departure: any) => {
              seatSummaryData.push({ id: departure.id, product_id: departure.product_id, departure_date: departure.departure_date, course: departure.course, seat: departure.seat, title: departure.products?.title ?? "" });
              departureUsageMap.set(String(departure.id), departure.course?.trim() === "정산용" ? "separate" : "pool");
              if (departure.products?.title) {
                departureProductMap.set(
                  String(departure.id),
                  departure.products.title,
                );
              }
            });
          }
          if (departureError || !departureData || departureData.length < 1000) break;
        }
      }

      // 4. 좌석 연결 상품을 필터 기준으로 사용
      const mappedData = reservations.map((item: any) => ({
        ...item,
        seat_usage: item.departure_id ? departureUsageMap.get(String(item.departure_id)) ?? "unknown" : "separate",

        reservation_people: (peopleData ?? []).filter(
          (person: any) => String(person.reservation_id) === String(item.id),
        ),

        filter_product:
          departureProductMap.get(String(item.departure_id)) || item.product,
      }));

      setList(mappedData as Reservation[]);
setSummaryDepartures(seatSummaryData);

void loadPaymentStatuses(
  mappedData.map((item) => String(item.id)),
);
    } catch (error) {
      console.error("LOAD RESERVATIONS CATCH", error);
      setList([]);
      setSummaryDepartures([]);
      alert("예약 목록을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  async function uploadTravelDocument(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];

    if (!file || !selected || !travelDocumentModal) {
      event.target.value = "";
      return;
    }

    const isImage = file.type.startsWith("image/");
    const isPdf = file.type === "application/pdf";

    if (!isImage && !isPdf) {
      alert("이미지 또는 PDF 파일만 등록할 수 있습니다.");
      event.target.value = "";
      return;
    }

    if (file.size > 30 * 1024 * 1024) {
      alert("파일 크기는 30MB 이하만 가능합니다.");
      event.target.value = "";
      return;
    }

    try {
      setTravelDocumentUploading(true);

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        alert("관리자 로그인을 다시 해주세요.");
        return;
      }

      const formData = new FormData();

      formData.append("reservationId", selected.id);
      formData.append("documentType", travelDocumentModal);
      formData.append("file", file);

      const response = await fetch("/api/admin/travel-documents", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "파일 등록에 실패했습니다.");
      }

      if (travelDocumentModal === "entry") {
        patchReservation(selected.id, {
          entry_declaration_file: result.path,
        });
      } else {
        patchReservation(selected.id, {
          qcode_file: result.path,
        });
      }

      alert("파일이 등록되었습니다.");

      setTravelDocumentModal(null);
    } catch (error) {
      console.error("TRAVEL DOCUMENT UPLOAD ERROR", error);

      alert(
        error instanceof Error
          ? error.message
          : "파일 등록 중 오류가 발생했습니다.",
      );
    } finally {
      setTravelDocumentUploading(false);
      event.target.value = "";
    }
  }

  async function viewTravelDocument(documentType: "entry" | "qcode") {
    if (!selected) return;

    // 클릭 순간 새 창을 먼저 열어둠
    // → fetch 끝난 뒤 window.open 하면 팝업 차단될 수 있어서 이렇게 합니다.
    const previewWindow = window.open("", "_blank");

    if (!previewWindow) {
      alert("팝업 차단을 해제해주세요.");
      return;
    }

    previewWindow.document.write(
      "<p style='font-family:sans-serif;padding:20px;'>파일을 불러오는 중입니다...</p>",
    );

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        previewWindow.close();
        alert("관리자 로그인을 다시 해주세요.");
        return;
      }

      const params = new URLSearchParams({
        reservationId: selected.id,
        documentType,
      });

      const response = await fetch(
        `/api/admin/travel-documents?${params.toString()}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "파일을 불러오지 못했습니다.");
      }

      if (!result.url) {
        throw new Error("파일 주소를 생성하지 못했습니다.");
      }

      previewWindow.location.href = result.url;
    } catch (error) {
      previewWindow.close();

      console.error("TRAVEL DOCUMENT VIEW ERROR", error);

      alert(
        error instanceof Error
          ? error.message
          : "파일을 불러오는 중 오류가 발생했습니다.",
      );
    }
  }

  async function deleteTravelDocument(documentType: "entry" | "qcode") {
    if (!selected) return;

    const documentName = documentType === "entry" ? "전자입국신고서" : "Q-CODE";

    const confirmed = window.confirm(
      `${documentName} 파일을 삭제하시겠습니까?`,
    );

    if (!confirmed) return;

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        alert("관리자 로그인을 다시 해주세요.");
        return;
      }

      const response = await fetch("/api/admin/travel-documents", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          reservationId: selected.id,
          documentType,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "파일 삭제에 실패했습니다.");
      }

      if (documentType === "entry") {
        patchReservation(selected.id, {
          entry_declaration_file: null,
        });
      } else {
        patchReservation(selected.id, {
          qcode_file: null,
        });
      }

      setTravelDocumentModal(null);

      alert(`${documentName} 파일이 삭제되었습니다.`);
    } catch (error) {
      console.error("TRAVEL DOCUMENT DELETE ERROR", error);

      alert(
        error instanceof Error
          ? error.message
          : "파일 삭제 중 오류가 발생했습니다.",
      );
    }
  }

  async function uploadItinerary(file?: File) {
    if (!selected) return;

    const uploadFile = file ?? itineraryFile;

    if (!uploadFile) {
      alert("일정표 파일을 선택해주세요.");
      return;
    }

    try {
      const fileExt = uploadFile.name.split(".").pop();
      const filePath = `${selected.id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("itineraries")
        .upload(filePath, uploadFile);

      if (uploadError) {
        console.error("ITINERARY UPLOAD ERROR", uploadError);
        alert(uploadError.message);
        return;
      }

      const { error: updateError } = await supabase
        .from("reservations")
        .update({
          itinerary_file: filePath,
        })
        .eq("id", selected.id);

      if (updateError) {
        console.error("ITINERARY DB ERROR", updateError);
        alert(updateError.message);
        return;
      }

      setSelected((prev) =>
        prev
          ? {
              ...prev,
              itinerary_file: filePath,
            }
          : prev,
      );

      alert("일정표가 업로드되었습니다.");

      setItineraryFile(null);

      await loadReservations();
    } catch (error) {
      console.error("ITINERARY ERROR", error);
      alert("일정표 업로드 중 오류가 발생했습니다.");
    }
  }

  async function deleteItinerary() {
    if (!selected?.itinerary_file) {
      alert("삭제할 일정표가 없습니다.");
      return;
    }

    const confirmed = window.confirm("등록된 일정표를 삭제하시겠습니까?");

    if (!confirmed) return;

    try {
      const filePath = selected.itinerary_file;

      // 1. Storage 파일 삭제
      const { error: storageError } = await supabase.storage
        .from("itineraries")
        .remove([filePath]);

      if (storageError) {
        console.error("ITINERARY DELETE ERROR", storageError);
        alert(storageError.message);
        return;
      }

      // 2. DB 일정표 경로 삭제
      const { error: updateError } = await supabase
        .from("reservations")
        .update({
          itinerary_file: null,
        })
        .eq("id", selected.id);

      if (updateError) {
        console.error("ITINERARY DB DELETE ERROR", updateError);
        alert(updateError.message);
        return;
      }

      // 3. 현재 열려 있는 예약 상세도 바로 갱신
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              itinerary_file: null,
            }
          : prev,
      );

      setItineraryFile(null);

      await loadReservations();

      alert("일정표가 삭제되었습니다.");
    } catch (error) {
      console.error("ITINERARY DELETE ERROR", error);
      alert("일정표 삭제 중 오류가 발생했습니다.");
    }
  }

  async function viewItinerary() {
    if (!selected?.itinerary_file) {
      alert("등록된 일정표가 없습니다.");
      return;
    }

    const { data } = supabase.storage
      .from("itineraries")
      .getPublicUrl(selected.itinerary_file);

    if (!data?.publicUrl) {
      alert("일정표를 불러오지 못했습니다.");
      return;
    }

    window.open(data.publicUrl, "_blank");
  }

  function patchReservation(id: string, patch: Partial<Reservation>) {
    setList((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );

    setSelected((current) =>
      current?.id === id ? { ...current, ...patch } : current,
    );
  }

  async function updateStatus(id: string, status: string) {
    const previous = list.find((item) => item.id === id)?.status || "대기";

    patchReservation(id, { status });
    setSavingId(id);

    const { error } = await supabase
      .from("reservations")
      .update({ status })
      .eq("id", id);

    setSavingId(null);

    if (error) {
      patchReservation(id, { status: previous });
      alert(error.message);
    }
  }

  async function saveMessage() {
    if (!selected || savingMessage) return;

    setSavingMessage(true);

    try {
      const newMessage = messageDraft.trim();

      const { data, error } = await supabase
        .from("reservations")
        .update({ message: newMessage })
        .eq("id", selected.id)
        .select("id, message")
        .single();

      if (error) {
        console.error("SAVE MESSAGE ERROR", error);
        alert(error.message);
        return;
      }

      patchReservation(selected.id, {
        message: data.message ?? "",
      });

      setMessageDraft(data.message ?? "");
      setIsEditingMessage(false);

      alert("고객 문의가 저장되었습니다.");
    } catch (error) {
      console.error("SAVE MESSAGE ERROR", error);
      alert("고객 문의 저장 중 오류가 발생했습니다.");
    } finally {
      setSavingMessage(false);
    }
  }

  async function saveMemo() {
    if (!selected) return;

    setSavingId(selected.id);

    const { error } = await supabase
      .from("reservations")
      .update({ memo: memoDraft.trim() })
      .eq("id", selected.id);

    setSavingId(null);

    if (error) {
      alert(error.message);
      return;
    }

    patchReservation(selected.id, { memo: memoDraft.trim() });
    alert("관리자 메모가 저장되었습니다.");
  }

  async function savePassportInfo() {
    if (!selected) return;

    const { data, error } = await supabase
      .from("reservations")
      .update({
        passport_name: selected.passport_name,
        passport_number: selected.passport_number,
        passport_birth: selected.passport_birth,
        passport_expiry: selected.passport_expiry,
      })
      .eq("id", selected.id)
      .select();
    if (error) {
      console.error("SAVE ERROR DETAIL", JSON.stringify(error, null, 2));

      alert(error.message);
      return;
    }
    alert("여권 정보 저장 완료");
  }
  async function remove(id: string) {
    if (!confirm("예약 내역을 삭제하시겠습니까?")) return;

    setDeletingId(id);
    const { data: people } = await supabase
      .from("reservation_people")
      .select("passport_image")
      .eq("reservation_id", id);
    if (people) {
      const files = people.map((p) => p.passport_image).filter(Boolean);

      if (files.length > 0) {
        const { data: removed, error: storageError } = await supabase.storage
          .from("passports")
          .remove(files);

        console.log("FILES :", files);
        console.log("REMOVED :", removed);
        console.log("STORAGE ERROR :", storageError);
      }
    }

    const targetReservation = list.find((item) => item.id === id);

    const confirmed = window.confirm(
      `${targetReservation?.name || "선택한 예약"} / ${
        targetReservation?.departure_date || "-"
      } / ${
        targetReservation?.product || "-"
      }\n\n정말 이 예약을 삭제하시겠습니까?\n삭제된 예약은 복구할 수 없습니다.`,
    );

    if (!confirmed) {
      setDeletingId(null);
      return;
    }

    //예약자삭제//
    const { error: peopleError } = await supabase
      .from("reservation_people")
      .delete()
      .eq("reservation_id", id);

    if (peopleError) {
      alert(peopleError.message);
      setDeletingId(null);
      return;
    }

    //예약삭제//
    const { data, error } = await supabase
      .from("reservations")
      .delete()
      .eq("id", id)
      .select();
    console.log("DELETE ID", id);
    console.log("DELETE RESULT", data);
    console.log("DELETE ERROR", error);
    setDeletingId(null);

    if (error) {
      alert(error.message);
      return;
    }

    setList((current) => current.filter((item) => item.id !== id));

    if (selected?.id === id) {
      setSelected(null);
    }
  }

  async function loadChecklist(reservationId: string) {
    const { data, error } = await supabase
      .from("reservation_checklists")
      .select("insurance_done, invoice_done")
      .eq("reservation_id", reservationId)
      .maybeSingle();

    if (error) {
      console.error("CHECKLIST LOAD ERROR", error);
      setInsuranceDone(false);
      setInvoiceDone(false);
      return;
    }

    setInsuranceDone(data?.insurance_done ?? false);
    setInvoiceDone(data?.invoice_done ?? false);
  }

  async function updateInsuranceDone(checked: boolean) {
    if (!selected) return;

    setSavingInsurance(true);

    try {
      const { error } = await supabase.from("reservation_checklists").upsert(
        {
          reservation_id: selected.id,
          insurance_done: checked,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "reservation_id",
        },
      );

      if (error) {
        console.error("INSURANCE CHECK ERROR", error);
        alert(error.message);
        return;
      }

      setInsuranceDone(checked);
    } finally {
      setSavingInsurance(false);
    }
  }

  async function markInvoiceDone() {
    if (!selected) return;

    const { error } = await supabase.from("reservation_checklists").upsert(
      {
        reservation_id: selected.id,
        insurance_done: insuranceDone,
        invoice_done: true,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "reservation_id",
      },
    );

    if (error) {
      console.error("INVOICE CHECK ERROR CODE:", error.code);
      console.error("INVOICE CHECK ERROR MESSAGE:", error.message);
      console.error("INVOICE CHECK ERROR DETAILS:", error.details);
      console.error("INVOICE CHECK ERROR HINT:", error.hint);

      alert(
        `인보이스 완료 저장 오류\n\n` +
          `message: ${error.message || "-"}\n` +
          `code: ${error.code || "-"}\n` +
          `details: ${error.details || "-"}\n` +
          `hint: ${error.hint || "-"}`,
      );

      return;
    }

    setInvoiceDone(true);
  }

  async function openDetail(item: Reservation) {
    setIsEditingCustomer(false);
    setEditPerson(null);
    setFailedPassportPreview(null);
    setSelected(item);
    setShowPersonForm(false);
    setMemoDraft(item.memo || "");
    setMessageDraft(item.message || "");
    setIsEditingMessage(false);
    await loadPeople(item.id);
    await loadDeparturePrice(item.departure_id);
    await loadChecklist(item.id);
  }

function resetFilters() {
  setSearch("");
  setProductFilter("전체");

  const defaultRange = getDefaultDepartureRange();

  setDepartureFrom(defaultRange.from);
  setDepartureTo(defaultRange.to);

  setCreatedFrom("");
  setCreatedTo("");

  setPage(1);
}

  // 상품 목록과 예약 검색에 같은 출발일 범위를 적용합니다.
  const departuresInRange = useMemo(() => {
    if (!departureFrom && !departureTo) return list;
    return list.filter((item) => {
      const date = toDateInputValue(item.departure_date);
      return (!departureFrom || date >= departureFrom) && (!departureTo || date <= departureTo);
    });
  }, [list, departureFrom, departureTo]);

  const productOptions = useMemo(() => Array.from(new Set(
    departuresInRange.map(item => item.filter_product || item.product).filter(Boolean),
  )), [departuresInRange]);

  const productFilter = productOptions.includes(selectedProductFilter) ? selectedProductFilter : "전체";
  useEffect(() => {
    if (selectedProductFilter !== productFilter) setProductFilter("전체");
  }, [selectedProductFilter, productFilter]);

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return departuresInRange.filter((item) => {
      const searchable = [
        item.name,
        item.phone,
        item.mobile || "",
        item.product,
        item.message,
        item.memo || "",
      ]
        .join(" ")
        .toLowerCase();

      if (keyword && !searchable.includes(keyword)) return false;
      if (
        productFilter !== "전체" &&
        (item.filter_product || item.product) !== productFilter
      )
        return false;

      const createdDate = toDateInputValue(item.created_at);

      if (createdFrom && createdDate < createdFrom) return false;
      if (createdTo && createdDate > createdTo) return false;

      return true;
    });
  }, [
    departuresInRange,
    search,
    productFilter,
    createdFrom,
    createdTo,
  ]);

  // 전체 상품 예약을 출발일별로 그룹화
  const departureGroups = useMemo(() => {
    const groups = new Map<string, Reservation[]>();

    filtered.forEach((reservation) => {
      const date = toDateInputValue(reservation.departure_date) || "미지정";

      if (!groups.has(date)) {
        groups.set(date, []);
      }

      groups.get(date)!.push(reservation);
    });

    return Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, reservations]) => ({
        date,
        reservations,
        count: reservations.length,
        productNames: Array.from(
          new Set(
            reservations.map((reservation) => reservation.product || "기타"),
          ),
        ),
        totals: summarizeReservations(reservations, toDateInputValue(new Date().toISOString())),
        seats: summarizeDateSeats(reservations, list, summaryDepartures),
      }));
  }, [filtered, list, summaryDepartures]);
  // 현재 필터에 해당하는 전체 출발일의 예약 인원 합계
  const todayKorea = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  const currentTotals = summarizeReservations(filtered, todayKorea);
  // 누적은 상품만 적용합니다. 검색어·접수일·출발일 필터 및 페이지와 독립적입니다.
  const cumulativeTotals = summarizeReservations(list.filter(item =>
    productFilter === "전체" || (item.filter_product || item.product) === productFilter
  ), todayKorea);
  // 페이지당 출발일 20개 표시
  const totalPages = Math.max(1, Math.ceil(departureGroups.length / PAGE_SIZE));

  const safePage = Math.min(page, totalPages);

  const paginatedGroups = departureGroups.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  // 기존 목록 렌더링과의 연결 유지
  const paginated = paginatedGroups.flatMap((group) => group.reservations);

  useEffect(() => {
    setPage(1);
  }, [
    search,
    productFilter,
    departureFrom,
    departureTo,
    createdFrom,
    createdTo,
  ]);

  const stats = useMemo(() => {
    const now = new Date();
    const today = toDateInputValue(now.toISOString());

    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    startOfWeek.setDate(startOfWeek.getDate() + diff);
    startOfWeek.setHours(0, 0, 0, 0);

    const startOfMonth = new Date(now);
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    return {
      total: list.filter(
        (item) => new Date(item.created_at).getTime() >= startOfMonth.getTime(),
      ).length,
      today: list.filter((item) => toDateInputValue(item.created_at) === today)
        .length,
      week: list.filter(
        (item) => new Date(item.created_at).getTime() >= startOfWeek.getTime(),
      ).length,
      consulting: list.filter((item) => item.status === "상담중").length,
    };
  }, [list]);
  async function uploadPassport(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file || !selected) return;

    try {
      setPassportUploading(true);

      const fileExt = file.name.split(".").pop();

      const fileName = `${selected.id}-${Date.now()}.${fileExt}`;

      const filePath = `passports/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("passports")
        .upload(filePath, file);

      if (uploadError) {
        throw uploadError;
      }

      const { data } = supabase.storage
        .from("passports")
        .getPublicUrl(filePath);

      await supabase
        .from("reservations")
        .update({
          passport_image: data.publicUrl,

          ocr_status: "대기",
        })
        .eq("id", selected.id);

      alert("여권 이미지 업로드 완료");
    } catch (error) {
      console.error(error);

      alert("여권 업로드 실패");
    } finally {
      setPassportUploading(false);
    }
  }

  if (loading && list.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100">
        <div className="rounded-xl bg-white px-8 py-6 text-gray-600 shadow">
          예약 내역을 불러오는 중입니다.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <div className="mx-auto max-w-[1600px] p-5 sm:p-7 lg:p-10">
        <ReservationHeader
          loading={loading}
          onAdd={() => setIsAddModalOpen(true)}
          onRefresh={() => void loadReservations()}
        />

        <div className="mb-7 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="이번 달 접수" value={stats.total} />

          <StatCard label="오늘 신규 접수" value={stats.today} />

          <StatCard label="이번 주 접수" value={stats.week} />

          <StatCard label="상담 진행중" value={stats.consulting} />
        </div>

        <div className="mb-7 rounded-3xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-gray-900">예약 검색</h2>

              <p className="mt-1 text-sm text-gray-500">
                고객명, 상품명, 출발일 기준으로 검색할 수 있습니다.
              </p>
            </div>

            <div className="rounded-full bg-gray-100 px-4 py-2 text-sm font-bold text-gray-700">
              검색 결과 {filtered.length}건
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
            <label className="xl:col-span-2">
              <span className="mb-2 block text-sm font-bold text-gray-700">
                🔎 통합 검색
              </span>

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="예약자 / 연락처 / 상품 / 문의"
                className="
           w-full rounded-xl
           border border-gray-200
           bg-gray-50
           px-4 py-3
           outline-none
           transition
           focus:border-gray-900
           focus:bg-white
           "
              />
            </label>

            <label>
              <span className="mb-2 block text-sm font-bold text-gray-700">
                상품 구분
              </span>

              <select
                value={productFilter}
                onChange={(event) => setProductFilter(event.target.value)}
                className="
           w-full rounded-xl
           border border-gray-200
           bg-gray-50
           px-4 py-3
           outline-none
           "
              >
                <option value="전체">전체</option>

                {productOptions.map((product) => (
                  <option key={product} value={product}>
                    {product}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="mb-2 block text-sm font-bold text-gray-700">
                출발 시작
              </span>

              <input
                type="date"
                value={departureFrom}
                min="1900-01-01"
                max="9999-12-31"
                onChange={(event) => {
                  const value = event.target.value;
                  const year = value.split("-")[0];

                  if (year.length > 4) return;

                  setDepartureFrom(value);
                }}
                className="
    w-full rounded-xl
    border border-gray-200
    bg-gray-50
    px-4 py-3
  "
              />
            </label>

            <label>
              <span className="mb-2 block text-sm font-bold text-gray-700">
                출발 종료 (미지정 시 제한 없음)
              </span>

              <input
                type="date"
                value={departureTo}
                min="1900-01-01"
                max="9999-12-31"
                onChange={(event) => {
                  const value = event.target.value;
                  const year = value.split("-")[0];

                  if (year.length > 4) return;

                  setDepartureTo(value);
                }}
                className="
    w-full rounded-xl
    border border-gray-200
    bg-gray-50
    px-4 py-3
  "
              />
            </label>
          </div>

          <div className="mt-4 flex justify-between">
            <div className="text-sm text-gray-500">
              접수일 필터와 출발일 필터를 함께 사용할 수 있습니다.
            </div>
            <button
              type="button"
              onClick={() => {
  alert("초기화 버튼 클릭 확인");
  resetFilters();
}}
              className="
          rounded-xl
          border border-gray-200
          bg-gray-50
          px-5 py-2.5
          text-sm font-bold
          text-gray-700
          hover:bg-gray-100
          "
            >
              초기화
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-[1450px] w-full">
              <thead className="bg-[#f8fafc] text-sm text-gray-600">
                <tr>
                  <th className="px-4 py-4 text-center">번호</th>
                  <th className="min-w-[180px] px-4 py-4 text-left">이름</th>
                  <th className="whitespace-nowrap px-2 py-4 text-center">일정</th>
                  <th className="px-4 py-4 text-center">명단</th>
                  <th className="px-4 py-4 text-left">연락처</th>
                  <th className="px-4 py-4 text-left">상품</th>
                  <th className="px-4 py-4 text-left">접수일</th>
                  <th className="min-w-[220px] px-4 py-4 text-left">문의내용</th>
                  <th className="px-4 py-4 text-left">상태</th>
                  <th className="px-4 py-4 text-center">관리</th>
                </tr>
              </thead>

              <tbody>
                {paginatedGroups.map((group) => (
                  <Fragment key={group.date}>
                    <tr
  className="border-t-2 border-blue-200"
  style={{
    background: getDepartureBackground(
      group.productNames,
      products,
    ),
  }}
>
                      <td colSpan={10} className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
  setClosedDepartureDates((current) =>
    current.includes(group.date)
      ? current.filter((date) => date !== group.date)
      : [...current, group.date],
  )
}
                          className="grid w-full grid-cols-[30%_40%_30%] items-center text-left"
                        >
                          <div className="flex items-center gap-2 font-bold text-blue-900">
                            <span>
                              {closedDepartureDates.includes(group.date) ? "▶" : "▼"}
                            </span>
                            <span>{formatDepartureHeading(group.date)}</span>
                          </div>

                          <div className="text-center text-sm font-semibold text-slate-700">
                            예약 {group.count}건 · 총좌석 {group.seats.capacity === null ? "확인 필요" : `${group.seats.capacity}석`}
                            {" · "}
                            <strong className="text-base font-extrabold text-emerald-800">
                              모객 {group.seats.booked}명
                            </strong>
                            {" · "}
                            <RemainingSeats seats={group.seats.remaining} />
                            {group.totals.separate > 0 && (
                              <span className="text-purple-800"> · 별도 {group.totals.separate}명</span>
                            )}
                            {group.totals.unknown > 0 && ` · 확인 필요 ${group.totals.unknown}명`}
                            {(search.trim() || createdFrom || createdTo) && <span className="block text-xs font-normal">좌석·모객·잔여는 표시된 상품의 해당 출발일 전체 기준</span>}
                          </div>

                          <div className="flex flex-wrap justify-end gap-1.5">
                            {group.productNames.map((product) => (
                              <span
                                key={product}
                                className="rounded-full border border-blue-200 bg-white px-2.5 py-1 text-xs font-bold text-blue-700 whitespace-nowrap"
                              >
                                ✈ {product}
                              </span>
                            ))}
                          </div>
                        </button>
                      </td>
                    </tr>

                    {!closedDepartureDates.includes(group.date) &&
                      group.reservations.map((item) => (
                        <tr
                          key={item.id}
                          className="
                   border-t border-gray-100
                   text-sm
                   transition
                   hover:bg-blue-50/40
                   "
                        >
                          <td className="px-4 py-4 text-center text-gray-500">
                            #{item.id.slice(0, 6)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 font-semibold text-gray-900">
  {item.name || "-"}

  {item.status !== "취소" && (
    <div className="mt-1 text-xs font-medium">
      {paymentStatusLoading ? (
        <span className="text-gray-400">입금 확인 중...</span>
      ) : paymentStatusError ? (
        <span className="text-gray-400">입금 확인 불가</span>
      ) : paymentStatusMap[item.id] === "정산완료" ? (
  <span className="font-bold text-emerald-700">✓ 정산 완료</span>
) : paymentStatusMap[item.id] === "잔금" ? (
  <span className="text-blue-600">✓ 잔금 입금</span>
      ) : paymentStatusMap[item.id] === "중도금" ? (
        <span className="text-amber-600">✓ 중도금 입금</span>
      ) : paymentStatusMap[item.id] === "계약금" ? (
        <span className="text-emerald-600">✓ 계약금 입금</span>
      ) : paymentStatusMap[item.id] ? (
        <span className="text-gray-600">✓ 기타 입금</span>
      ) : (
        <span className="text-red-500">● 미입금</span>
      )}
    </div>
  )}
</td>

                          <td className="whitespace-nowrap px-2 py-4 text-center font-medium text-gray-700">
                            {courseByDeparture.get(String(item.departure_id)) ?? "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-center">
                            {(() => {
                              const roster = getRosterProgress(item);

                              return roster.isComplete ? (
                                <div>
                                  <div className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                                    ✅ 명단 {roster.completedCount}/
                                    {roster.expectedCount}
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
                                    ⚠ 명단 {roster.completedCount}/
                                    {roster.expectedCount}
                                  </div>

                                  <div className="mt-1 text-xs font-semibold text-red-500">
                                    {roster.missingCount}명 미입력
                                  </div>
                                </div>
                              );
                            })()}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4">
                            <div className="space-y-1">
                              {item.phone && (
                                <a
                                  href={`tel:${item.phone}`}
                                  className="block text-blue-600 hover:underline"
                                >
                                  ☎ {formatPhoneNumber(item.phone)}
                                </a>
                              )}

                              {item.mobile && (
                                <a
                                  href={`tel:${item.mobile}`}
                                  className="block text-blue-600 hover:underline"
                                >
                                  📱 {formatPhoneNumber(item.mobile)}
                                </a>
                              )}

                              {!item.phone && !item.mobile && (
                                <span className="text-gray-300">-</span>
                              )}
                            </div>
                          </td>

                          <td className="max-w-[260px] px-4 py-4">
                            <div
                              className="
    font-bold
    text-gray-900
    truncate
    "
                              title={item.product}
                            >
                              ✈ {item.product || "-"}
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4 text-gray-500">
                            {formatDateTime(item.created_at)}
                          </td>

                          <td className="max-w-[380px] px-4 py-4">
                            <button
                              type="button"
                              onClick={() => void openDetail(item)}
                              className="block w-full truncate text-left text-gray-700 hover:text-black hover:underline"
                              title={item.message}
                            >
                              {item.message || "문의내용 없음"}
                            </button>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <select
                              value={item.status || "대기"}
                              disabled={savingId === item.id}
                              onChange={(event) =>
                                void updateStatus(item.id, event.target.value)
                              }
                              className={`rounded-full border px-3 py-2 text-sm font-semibold outline-none ${statusClass(
                                item.status || "대기",
                              )}`}
                            >
                              {STATUS_OPTIONS.map((status) => (
                                <option key={status} value={status}>
                                  {status}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <div className="flex justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => void openDetail(item)}
                                className="rounded-lg bg-gray-900 px-3 py-2 text-xs font-semibold text-white hover:bg-black"
                              >
                                상세
                              </button>

                              <button
                                type="button"
                                disabled={deletingId === item.id}
                                onClick={() => void remove(item.id)}
                                className="rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
                              >
                                {deletingId === item.id ? "삭제중" : "삭제"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </Fragment>
                ))}

                {paginated.length === 0 && (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-4 py-16 text-center text-gray-500"
                    >
                      조건에 맞는 예약 내역이 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 border-t border-gray-100 px-5 py-4 text-sm">
            <div>
              <p className="font-semibold">현재 조회 · 예약 {currentTotals.bookings}건 · 전체 {currentTotals.total}명</p>
              <p className="mt-1">모객 {currentTotals.pool}명{currentTotals.separate > 0 && ` · 별도 항공·좌석 미사용 ${currentTotals.separate}명`}{currentTotals.unknown > 0 && ` · 좌석 구분 확인 필요 ${currentTotals.unknown}명`}</p>
              <p className="mt-1 text-xs text-gray-500">현재 날짜·검색 조건 기준 · 인원 합계는 취소 제외, 인솔자 포함</p>
            </div>
            <div className="rounded-lg bg-blue-50 p-3 text-blue-900">
              <p className="font-semibold">{productFilter === "전체" ? "전체 상품" : productFilter} 누적 · 지난 출발 포함 · 모객 {cumulativeTotals.pool}명</p>
              <p className="mt-1">출발 완료 {cumulativeTotals.departed}명 + 출발 예정·당일 {cumulativeTotals.upcoming}명{cumulativeTotals.undated > 0 && ` · 날짜 미지정 ${cumulativeTotals.undated}명`}{cumulativeTotals.separate > 0 && ` · 별도 ${cumulativeTotals.separate}명`}{cumulativeTotals.unknown > 0 && ` · 확인 필요 ${cumulativeTotals.unknown}명`}</p>
              <p className="mt-1 text-xs">{cumulativeTotals.from ? `${cumulativeTotals.from} ~ ${cumulativeTotals.to}` : "집계할 출발일 없음"} · 상품 선택만 적용 · 취소 제외</p>
              <p className="mt-1 text-xs">시트와 비교할 때는 상품과 집계 기간이 같은지 확인해주세요.</p>
            </div>
          </div>
          <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-gray-500">
              조회 {filtered.length}건 (취소 포함) · {safePage}/
              {totalPages} 페이지
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                이전
              </button>

              {Array.from({ length: totalPages }, (_, index) => index + 1)
                .filter(
                  (pageNumber) =>
                    pageNumber === 1 ||
                    pageNumber === totalPages ||
                    Math.abs(pageNumber - safePage) <= 2,
                )
                .map((pageNumber, index, visiblePages) => {
                  const previous = visiblePages[index - 1];
                  const showGap = previous && pageNumber - previous > 1;

                  return (
                    <span key={pageNumber} className="flex items-center gap-2">
                      {showGap && <span className="text-gray-400">...</span>}
                      <button
                        type="button"
                        onClick={() => setPage(pageNumber)}
                        className={`h-9 min-w-9 rounded-lg px-3 text-sm font-semibold ${
                          safePage === pageNumber
                            ? "bg-gray-900 text-white"
                            : "border border-gray-300 bg-white text-gray-700"
                        }`}
                      >
                        {pageNumber}
                      </button>
                    </span>
                  );
                })}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                다음
              </button>
            </div>
          </div>
        </div>
      </div>
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-2xl bg-white p-6">
            <div className="flex items-center justify-between border-b p-6">
              <h2 className="text-xl font-bold">예약 등록</h2>

              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-2xl text-gray-400 hover:text-gray-700"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-6 p-6">
              <div className="relative">
                <label className="mb-2 block text-sm font-semibold">
                  예약자명
                </label>

                <PartnerNameInput
                  partners={partners}
                  value={newReservation.name}
                  onChange={name => setNewReservation(prev => ({ ...prev, name }))}
                  onSelect={partner => setNewReservation(prev => ({
                    ...prev,
                    name: partner.name,
                    phone: partner.phone ?? "",
                    mobile: partner.mobile ?? "",
                  }))}
                  className="w-full rounded-xl border px-4 py-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold">
                  연락처
                </label>

                <input
                  type="text"
                  value={newReservation.phone}
                  onChange={(e) =>
                    setNewReservation({
                      ...newReservation,
                      phone: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border px-4 py-3"
                  placeholder="010-0000-0000"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold">
                  휴대폰
                </label>

                <input
                  type="text"
                  value={newReservation.mobile}
                  onChange={(e) =>
                    setNewReservation({
                      ...newReservation,
                      mobile: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border px-4 py-3"
                  placeholder="010-0000-0000"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold">상품</label>

                <select
                  className="w-full rounded-xl border px-4 py-3"
                  value={isCustomProduct ? "기타" : newReservation.product}
                  onChange={(e) => {
                    const productTitle = e.target.value;

                    if (productTitle === "기타") {
                      setIsCustomProduct(true);
                      setCustomProductName("");

                      setUseSeatPool(false);
                      setSeatProductId("");
                      setSeatDepartures([]);
                      setSeatDepartureId("");

                      setNewReservation({
                        ...newReservation,
                        product: "",
                        departure_id: "",
                        departure_date: "",
                      });

                      setDepartures([]);
                      return;
                    }
                    setIsManualDeparture(false);
                    setIsCustomProduct(false);
                    setCustomProductName("");

                    const product = products.find(
                      (p) => p.title === productTitle,
                    );

                    setNewReservation({
                      ...newReservation,
                      product: productTitle,
                      departure_id: "",
                      departure_date: "",
                    });

                    setDepartures([]);

                    if (product) {
                      void loadDepartures(product.id);
                    }
                  }}
                >
                  <option value="">상품 선택</option>

                  {products.map((product) => (
                    <option key={product.id} value={product.title}>
                      {product.title}
                    </option>
                  ))}

                  <option value="기타">기타 (직접입력)</option>
                </select>
                {newReservation.product === "기타" && (
                  <input
                    type="text"
                    placeholder="상품명을 직접 입력하세요."
                    className="mt-3 w-full rounded-xl border px-4 py-3"
                    onChange={(e) =>
                      setNewReservation({
                        ...newReservation,
                        product: e.target.value,
                      })
                    }
                  />
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold">
                  출발일
                </label>

                {isCustomProduct ? (
                  <div className="space-y-3">
                    <input
                      type="date"
                      min="1900-01-01"
                      max="9999-12-31"
                      value={newReservation.departure_date}
                      disabled={useSeatPool}
                      onChange={(e) => {
                        const value = e.target.value;
                        const year = value.split("-")[0];

                        if (year.length > 4) return;

                        setNewReservation({
                          ...newReservation,
                          departure_id: "",
                          departure_date: value,
                        });
                      }}
                      className="w-full rounded-xl border px-4 py-3 disabled:bg-gray-100 disabled:text-gray-400"
                    />

                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-gray-600">
                      <input
                        type="checkbox"
                        checked={useSeatPool}
                        onChange={(e) => {
                          const checked = e.target.checked;

                          setUseSeatPool(checked);
                          setSeatProductId("");
                          setSeatDepartures([]);
                          setSeatDepartureId("");

                          setNewReservation({
                            ...newReservation,
                            departure_id: "",
                            departure_date: "",
                          });
                        }}
                      />
                      기존 상품 좌석에서 차감
                    </label>

                    {useSeatPool && (
                      <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
                        <div className="text-sm font-bold text-blue-800">
                          좌석 차감 기준
                        </div>

                        <select
                          value={seatProductId}
                          onChange={(e) => {
                            const productId = e.target.value;

                            setSeatProductId(productId);
                            setSeatDepartureId("");
                            setSeatDepartures([]);

                            setNewReservation({
                              ...newReservation,
                              departure_id: "",
                              departure_date: "",
                            });

                            void loadSeatDepartures(productId);
                          }}
                          className="w-full rounded-xl border bg-white px-4 py-3"
                        >
                          <option value="">기준 상품 선택</option>

                          {products.map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.title}
                            </option>
                          ))}
                        </select>

                        <select
                          value={seatDepartureId}
                          disabled={!seatProductId}
                          onChange={(e) => {
                            const departureId = e.target.value;

                            const selectedDeparture = seatDepartures.find(
                              (departure) =>
                                String(departure.id) === departureId,
                            );

                            setSeatDepartureId(departureId);

                            setNewReservation({
                              ...newReservation,
                              departure_id: departureId,
                              departure_date:
                                selectedDeparture?.departure_date ?? "",
                            });
                          }}
                          className="w-full rounded-xl border bg-white px-4 py-3 disabled:bg-gray-100"
                        >
                          <option value="">좌석 차감 출발일 선택</option>

                          {seatDepartures.map((departure) => (
                            <option key={departure.id} value={departure.id}>
                              {departure.departure_date} ·{" "}
                              {departure.variant ||
                                departure.course ||
                                "코스 미지정"}{" "}
                              · {Number(departure.price || 0).toLocaleString()}
                              원
                            </option>
                          ))}
                        </select>

                        <div className="text-xs leading-5 text-blue-700">
                          상품명은 직접입력 상품으로 유지되며, 좌석만 선택한
                          출발일의 공유 좌석에서 차감됩니다.
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <select
                      value={newReservation.departure_id}
                      disabled={isManualDeparture}
                      onChange={(e) => {
                        const selectedDeparture = departures.find(
                          (departure) =>
                            String(departure.id) === e.target.value,
                        );

                        setNewReservation({
                          ...newReservation,
                          departure_id: e.target.value,
                          departure_date:
                            selectedDeparture?.departure_date ?? "",
                        });
                      }}
                      className="w-full rounded-xl border px-4 py-3 disabled:bg-gray-100 disabled:text-gray-400"
                    >
                      <option value="">출발일 선택</option>

                      {departures.map((departure) => (
                        <option key={departure.id} value={departure.id}>
                          {departure.departure_date} ·{" "}
                          {departure.variant ||
                            departure.course ||
                            "코스 미지정"}{" "}
                          · {Number(departure.price || 0).toLocaleString()}원
                        </option>
                      ))}
                    </select>

                    <div className="mt-3">
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600">
                        <input
                          type="checkbox"
                          checked={isManualDeparture}
                          onChange={(e) => {
                            const checked = e.target.checked;

                            setIsManualDeparture(checked);

                            setNewReservation({
                              ...newReservation,
                              departure_id: "",
                              departure_date: "",
                            });
                          }}
                        />
                        목록에 없는 과거 출발일 직접 입력
                      </label>

                      <div className="ml-6 mt-1 text-xs font-medium text-amber-700">
                        ※ 과거 예약 누락분 정산시에만 사용해주세요.
                      </div>
                    </div>

                    {isManualDeparture && (
                      <input
                        type="date"
                        min="1900-01-01"
                        max="9999-12-31"
                        value={newReservation.departure_date}
                        onChange={(e) => {
                          const value = e.target.value;
                          const year = value.split("-")[0];

                          if (year.length > 4) return;

                          setNewReservation({
                            ...newReservation,
                            departure_id: "",
                            departure_date: value,
                          });
                        }}
                        className="mt-3 w-full rounded-xl border px-4 py-3"
                      />
                    )}
                  </>
                )}

                {isCustomProduct && (
                  <div className="mt-3 space-y-3">
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
                      <div className="font-bold">
                        ※ 기타(직접입력) 사용 안내
                      </div>

                      <div className="mt-1">
                        단독견적 · 인센티브 등 별도 상품을 등록하지 않고 예약을
                        생성할 때 사용해주세요.
                        <br />
                        기존 전세기 좌석을 사용하는 경우에는{" "}
                        <span className="font-bold">
                          ‘기존 상품 좌석에서 차감’
                        </span>
                        을 체크해주세요.
                      </div>
                    </div>

                    <input
                      type="text"
                      value={customProductName}
                      onChange={(e) => {
                        const value = e.target.value;

                        setCustomProductName(value);

                        setNewReservation({
                          ...newReservation,
                          product: value,
                        });
                      }}
                      className="w-full rounded-xl border px-4 py-3"
                      placeholder="상품명을 직접 입력하세요."
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold">
                  인원수
                </label>

                <input
                  type="number"
                  min="1"
                  value={newReservation.people_count}
                  onChange={(e) =>
                    setNewReservation({
                      ...newReservation,
                      people_count: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border px-4 py-3"
                  placeholder="인원수를 입력하세요."
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold">상태</label>

                <select
                  className="w-full rounded-xl border px-4 py-3"
                  value={newReservation.status}
                  onChange={(e) =>
                    setNewReservation({
                      ...newReservation,
                      status: e.target.value,
                    })
                  }
                >
                  <option value="대기">홀딩</option>
                  <option value="확정">확정</option>
                  <option value="취소">취소</option>
                </select>
                <div className="mt-2 text-xs leading-5 text-gray-500">
                  ※ 홀딩과 확정은 좌석이 차감되며, 취소는 좌석에서 제외됩니다.
                </div>
              </div>
              <div className="col-span-2">
                <label className="mb-2 block text-sm font-semibold">
                  문의내용
                </label>

                <textarea
                  rows={4}
                  value={newReservation.message}
                  onChange={(e) =>
                    setNewReservation({
                      ...newReservation,
                      message: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border px-4 py-3"
                  placeholder="문의내용을 입력하세요."
                />
              </div>
              <div className="col-span-2 flex justify-center gap-3 p-6">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="rounded-xl border px-6 py-3 font-semibold hover:bg-gray-100"
                >
                  취소
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void addReservation();
                  }}
                  className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700"
                >
                  예약 등록
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selected && (
        <div
          className="
          fixed inset-0 z-50
          flex items-center justify-center
          bg-black/50
          p-4
          "
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeDetail();
            }
          }}
        >
          <div
            className={`
            max-h-[92vh]
            w-full
            ${editPerson ? "max-w-6xl" : "max-w-3xl"}
            overflow-y-auto
            rounded-3xl
            bg-white
            shadow-2xl
            `}
          >
            {/* HEADER */}

            <div
              className="
              flex items-center justify-between
              border-b
              px-7 py-6
              "
            >
              <div>
                <h2 className="text-2xl font-black text-gray-900">
                  ✈ 예약 상세
                </h2>
                <button
                  type="button"
                  disabled={loadingTransfer || selected.status === "취소"}
                  onClick={openTransfer}
                  className="mt-3 rounded-lg bg-blue-600 px-4 py-2
             text-sm font-bold text-white
             disabled:opacity-50"
                >
                  {loadingTransfer ? "조회 중..." : "🔄 예약 이동"}
                </button>
                {showTransfer && (
                  <div className="mt-4 rounded-xl border bg-blue-50 p-4">
                    <p className="mb-2 text-sm font-bold text-gray-800">
                      이동할 출발일 선택
                    </p>

                    <select
                      value={targetTransferId}
                      onChange={(e) => setTargetTransferId(e.target.value)}
                      className="w-full rounded-lg border bg-white p-3 text-sm"
                    >
                      <option value="">출발일을 선택하세요</option>

                      {transferDepartures.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.departure_date} / {d.course}
                          {d.variant ? ` / ${d.variant}` : ""}
                        </option>
                      ))}
                    </select>

                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowTransfer(false);
                          setTargetTransferId("");
                        }}
                        className="rounded-lg border bg-white px-4 py-2 text-sm"
                      >
                        취소
                      </button>

                      <button
                        type="button"
                        disabled={!targetTransferId || loadingTransfer}
                        onClick={handleTransferValidation}
                        className="rounded-lg bg-blue-600 px-4 py-2
             text-sm font-bold text-white
             disabled:opacity-50"
                      >
                        {loadingTransfer ? "확인 중..." : "이동 대상 확인"}
                      </button>
                      <button
                        type="button"
                        disabled={!targetTransferId || loadingTransfer}
                        onClick={handleTransferExecute}
                        className="rounded-lg bg-emerald-600 px-4 py-2
    text-sm font-bold text-white
    disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {loadingTransfer ? "처리 중..." : "✅ 예약 이동 확정"}
                      </button>
                    </div>
                  </div>
                )}
                <p className="mt-1 text-sm text-gray-500">
                  접수일 {formatDateTime(selected.created_at)}
                </p>
              </div>
            </div>

            <div className="space-y-6 p-7">
              {/* 고객 정보 */}
              <div
                className="
                rounded-2xl
                bg-gray-50
                p-6
                "
              >
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="font-black text-gray-900">👤 고객 정보</h3>

                  <button
                    type="button"
                    onClick={() => {
                      setEditCustomerName(selected.name ?? "");
                      void loadPartners();
                      setEditCustomerPhone(selected.phone ?? "");
                      setEditCustomerMobile(selected.mobile ?? "");
                      setIsEditingCustomer(true);
                    }}
                    className="text-sm font-bold text-blue-600 hover:underline"
                  >
                    수정
                  </button>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  {isEditingCustomer ? (
                    <>
                      <div>
                        <div className="mb-1 text-xs text-gray-500">예약자</div>
                        <PartnerNameInput
                          partners={partners}
                          value={editCustomerName}
                          onChange={setEditCustomerName}
                          onSelect={partner => {
                            setEditCustomerName(partner.name);
                            setEditCustomerPhone(partner.phone ?? "");
                            setEditCustomerMobile(partner.mobile ?? "");
                          }}
                          className="w-full rounded-lg border bg-white px-3 py-2 font-semibold"
                        />
                      </div>

                      <div>
                        <div className="mb-1 text-xs text-gray-500">연락처</div>
                        <input
                          type="text"
                          value={editCustomerPhone}
                          onChange={(e) => setEditCustomerPhone(e.target.value)}
                          className="w-full rounded-lg border bg-white px-3 py-2 font-semibold"
                        />
                      </div>
                      <div>
                        <div className="mb-1 text-xs text-gray-500">휴대폰</div>

                        <input
                          type="text"
                          value={editCustomerMobile}
                          onChange={(e) =>
                            setEditCustomerMobile(e.target.value)
                          }
                          className="w-full rounded-lg border bg-white px-3 py-2 font-semibold"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <Detail label="예약자" value={selected.name} />
                      <Detail label="연락처" value={selected.phone} />
                      <Detail label="휴대폰" value={selected.mobile} />
                    </>
                  )}
                </div>

                {isEditingCustomer && (
                  <div className="mt-5 flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const { error } = await supabase
                          .from("reservations")
                          .update({
                            name: editCustomerName.trim(),
                            phone: editCustomerPhone.trim(),
                            mobile: editCustomerMobile.trim(),
                          })
                          .eq("id", selected.id);

                        if (error) {
                          console.error(error);
                          alert("고객 정보 수정에 실패했습니다.");
                          return;
                        }

                        setSelected({
                          ...selected,
                          name: editCustomerName.trim(),
                          phone: editCustomerPhone.trim(),
                          mobile: editCustomerMobile.trim(),
                        });

                        setList((prev) =>
                          prev.map((item) =>
                            item.id === selected.id
                              ? {
                                  ...item,
                                  name: editCustomerName.trim(),
                                  phone: editCustomerPhone.trim(),
                                  mobile: editCustomerMobile.trim(),
                                }
                              : item,
                          ),
                        );

                        setIsEditingCustomer(false);
                        alert("고객 정보가 수정되었습니다.");
                      }}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white"
                    >
                      저장
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingCustomer(false);
                        setEditCustomerName("");
                        setEditCustomerPhone("");
                      }}
                      className="rounded-lg border bg-white px-4 py-2 text-sm font-bold text-gray-600"
                    >
                      취소
                    </button>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap gap-3">
                  <a
                    href={`tel:${selected.mobile || selected.phone}`}
                    className="
      rounded-xl
      bg-green-600
      px-5 py-3
      text-sm
      font-bold
      text-white
    "
                  >
                    📞 전화하기
                  </a>

                  {selectedProduct?.requires_entry_declaration && (
                    <button
                      type="button"
                      onClick={() => setTravelDocumentModal("entry")}
                      className="
        rounded-xl
        bg-indigo-600
        px-5 py-3
        text-sm
        font-bold
        text-white
        hover:bg-indigo-700
      "
                    >
                      {selected.entry_declaration_file
                        ? "🛂 전자입국신고서 보기"
                        : "🛂 전자입국신고서 등록"}
                    </button>
                  )}

                  {selectedProduct?.requires_qcode && (
                    <button
                      type="button"
                      onClick={() => setTravelDocumentModal("qcode")}
                      className="
        rounded-xl
        bg-cyan-600
        px-5 py-3
        text-sm
        font-bold
        text-white
        hover:bg-cyan-700
      "
                    >
                      {selected.qcode_file
                        ? "🩺 Q-CODE 보기"
                        : "🩺 Q-CODE 등록"}
                    </button>
                  )}
                </div>
              </div>
              {selected &&
                (() => {
                  const roster = getRosterProgress(selected);

                  const rosterDone = roster.isComplete;

                  const completedCount = [
                    rosterDone,
                    insuranceDone,
                    requestDone,
                    invoiceDone,
                  ].filter(Boolean).length;

                  const totalCount = 4;

                  const progress = Math.round(
                    (completedCount / totalCount) * 100,
                  );

                  return (
                    <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50/40 p-5">
                      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-bold text-gray-900">
                            ✈️ 출발 준비 체크리스트
                          </h3>

                          <p className="mt-1 text-sm text-gray-500">
                            출발 전 준비사항을 자동으로 확인합니다.
                          </p>
                        </div>

                        <div className="text-right">
                          <div className="text-sm font-bold text-blue-700">
                            {completedCount}/{totalCount} 완료
                          </div>

                          <div className="mt-1 text-xs text-gray-500">
                            준비율 {progress}%
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3">
                        {/* 예약자 명단 */}
                        <div className="flex items-center justify-between rounded-lg bg-white p-3">
                          <div>
                            <div className="font-semibold text-gray-800">
                              👥 예약자 명단
                            </div>

                            <div className="mt-1 text-xs text-gray-500">
                              {roster.completedCount}/{roster.expectedCount}명
                              입력
                            </div>
                          </div>

                          <span
                            className={`text-sm font-bold ${
                              rosterDone ? "text-emerald-600" : "text-red-500"
                            }`}
                          >
                            {rosterDone
                              ? "✅ 완료"
                              : `⚠ ${roster.missingCount}명 미입력`}
                          </span>
                        </div>

                        {/* 여행자보험 */}
                        <div className="flex items-center justify-between rounded-lg bg-white p-3">
                          <div>
                            <div className="font-semibold text-gray-800">
                              🛡️ 여행자보험
                            </div>

                            <div className="mt-1 text-xs text-gray-500">
                              보험 가입이 완료되었으면 체크해주세요.
                            </div>
                          </div>

                          <label className="flex cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              checked={insuranceDone}
                              disabled={savingInsurance}
                              onChange={(e) =>
                                void updateInsuranceDone(e.target.checked)
                              }
                              className="h-5 w-5 cursor-pointer"
                            />

                            <span
                              className={`text-sm font-bold ${
                                insuranceDone
                                  ? "text-emerald-600"
                                  : "text-gray-500"
                              }`}
                            >
                              {insuranceDone ? "✅ 완료" : "미완료"}
                            </span>
                          </label>
                        </div>

                        {/* 일정표 */}
                        <div className="flex items-center justify-between rounded-lg bg-white p-3">
                          <div>
                            <div className="font-semibold text-gray-800">
                              📋 일정표(확정서)
                            </div>
                            <div className="mt-2">
                              <ReservationConfirmationDownload
                                key={selected.id + selected.departure_id}
                                reservation={selected}
                              />
                            </div>

                            <div className="mt-1 text-xs text-gray-500">
                              확정서를 생성한 후 한글에서 필요한 내용을 수정할
                              수 있습니다.
                            </div>
                          </div>
                        </div>

                        {/* 수배의뢰서 */}
                        <div className="flex items-center justify-between rounded-lg bg-white p-3">
                          <div>
                            <div className="font-semibold text-gray-800">
                              📋 수배의뢰서
                            </div>

                            <div className="mt-1 text-xs text-gray-500">
                              해당 예약이 포함된 수배의뢰서 생성 여부를 자동으로
                              확인합니다.
                            </div>
                          </div>

                          <div className="text-right" aria-live="polite">
                            <span className={`text-sm font-bold ${requestDone ? "text-emerald-600" : requestStatus === "loading" ? "text-gray-500" : "text-red-500"}`}>
                              {requestStatus === "loading" ? "확인 중…" : requestStatus === "error" ? "⚠ 확인 실패" : requestDone ? "✅ 생성완료" : "⚠ 미생성"}
                            </span>
                            {requestStatus === "error" && <button type="button" onClick={refreshRequestStatus} className="ml-2 text-xs text-blue-600 underline">다시 확인</button>}
                          </div>
                        </div>

                        {/* 인보이스 */}
                        <div className="flex items-center justify-between rounded-lg bg-white p-3">
                          <div>
                            <div className="font-semibold text-gray-800">
                              📄 잔금 인보이스
                            </div>

                            <div className="mt-1 text-xs text-gray-500">
                              잔금 인보이스 인쇄&저장 실행 여부를 자동으로
                              확인합니다.
                            </div>
                          </div>

                          <span
                            className={`text-sm font-bold ${
                              invoiceDone ? "text-emerald-600" : "text-red-500"
                            }`}
                          >
                            {invoiceDone ? "✅ 생성완료" : "⚠ 미생성"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              <div className="mt-6 rounded-xl border p-5">
                <h3 className="mb-4 font-bold">👥 예약자 명단 관리</h3>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowPersonForm(true)}
                    className="
      rounded-lg
      bg-blue-600
      px-4
      py-2
      font-bold
      text-white
    "
                  >
                    + 예약자 추가
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBulkPersonCount("");
                      setShowBulkPersonForm(true);
                    }}
                    className="
    rounded-lg
    bg-emerald-600
    px-4
    py-2
    font-bold
    text-white
  "
                  >
                    👥 인원 일괄 추가
                  </button>
                  <label className={`rounded-lg bg-violet-600 px-4 py-2 font-bold text-white ${bulkPassportUploading || passportUploading || savingPerson ? "opacity-50" : "cursor-pointer"}`}>
                    {bulkPassportUploading ? "여권 등록 중..." : "여권 일괄등록"}
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={bulkPassportUploading || passportUploading || savingPerson}
                      onChange={uploadBulkPassports}
                    />
                  </label>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowInvoiceModal(true)}
                    className="
      rounded-lg
      bg-blue-600
      px-4
      py-2
      font-bold
      text-white
    "
                  >
                    📄 인보이스 생성
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!selected) return;

                      if (selected.departure_id) {
                        window.location.href = `/admin/departures/${selected.departure_id}#settlement`;
                        return;
                      }

                      window.location.href = `/admin/reservations/${selected.id}/settlement`;
                    }}
                    className="
    rounded-lg
    bg-amber-500
    px-4
    py-2
    font-bold
    text-white
  "
                  >
                    💰 정산 바로가기
                  </button>
                  <ReservationRoomAssignment key={selected.id} reservationId={selected.id} departureId={selected.departure_id} name={selected.name} />
                </div>
                <ReservationPayments key={selected.id} reservationId={selected.id} />
                <p className="mt-3 text-sm text-gray-500">
                  사진을 파일명 순으로 정렬해 명단 순서대로 연결합니다. 대상은 여권 사진과 정보가 비어 있는 임시 예약자와 인솔자입니다. 추가 등록은 남은 빈자리부터 이어집니다.
                </p>
                <div className="mt-3">
                  <input
                    type="text"
                    value={personSearch}
                    onChange={(e) => setPersonSearch(e.target.value)}
                    placeholder="예약자 한글 이름 검색"
                    className="
      w-full
      rounded-xl
      border
      border-gray-300
      bg-white
      px-4
      py-3
      text-sm
      outline-none
      transition
      focus:border-blue-500
      focus:ring-2
      focus:ring-blue-100
    "
                  />
                </div>
                {showBulkPersonForm && (
                  <div className="mt-4 rounded-xl border bg-gray-50 p-4">
                    <div className="flex items-end gap-3">
                      <div>
                        <label className="mb-1 block text-sm font-bold">
                          총 예약인원
                        </label>

                        <input
                          type="number"
                          min="1"
                          value={bulkPersonCount}
                          
onChange={(e) => {
  setBulkPersonCount(e.target.value);
  setBulkDeleteIds([]);
}}

                          placeholder="예) 20"
                          className="w-32 rounded-lg border bg-white px-3 py-2"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={saveBulkPeople}
                        className="rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white"
                      >
                        인원 맞추기
                      </button>

                      <button
                        type="button"
                        
onClick={() => {
  setShowBulkPersonForm(false);
  setBulkPersonCount("");
  setBulkDeleteIds([]);
}}

                        className="rounded-lg border bg-white px-4 py-2"
                      >
                        취소
                      </button>
                    </div>

                    <div className="mt-2 text-sm text-gray-500">
                      현재 고객{" "}
                      {selected?.people?.filter((person) => !person.is_guide)
                        .length ?? 0}
                      명{" · "}
                      인솔자{" "}
                      {selected?.people?.filter((person) => person.is_guide)
                        .length ?? 0}
                      명
                    </div>

{bulkReduction.reduceCount > 0 && (
  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
    <div className="font-bold text-amber-900">
      예약 인원 감축: {bulkReduction.reduceCount}명
    </div>

    <p className="mt-1 text-sm text-amber-800">
      삭제할 고객을 선택해주세요. 인솔자는 제외됩니다.
    </p>

    <button
      type="button"
      onClick={() => {
        const ids = bulkReduction.temporaryPeople
          .slice(0, bulkReduction.reduceCount)
          .map((person) => person.id);

        setBulkDeleteIds(ids);
      }}
      className="mt-3 rounded-lg border border-amber-400 bg-white px-3 py-2 text-sm font-bold text-amber-900"
    >
      임시 예약자 자동 선택
    </button>

    <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
      {(selected?.people ?? [])
        .filter((person) => !person.is_guide)
        .map((person) => {
          const isTemporary = bulkReduction.temporaryPeople.some(
            (item) => item.id === person.id,
          );

          return (
            <label
              key={person.id}
              className="flex cursor-pointer items-center gap-3 rounded-lg border bg-white p-3"
            >
              <input
                type="checkbox"
                checked={bulkDeleteIds.includes(person.id)}
                onChange={(e) => {
                  setBulkDeleteIds((prev) =>
                    e.target.checked
                      ? [...prev, person.id]
                      : prev.filter((id) => id !== person.id),
                  );
                }}
                className="h-4 w-4"
              />

              <span className="text-sm font-medium">
                {person.name}
              </span>

              {isTemporary && (
                <span className="text-xs text-emerald-700">
                  임시 명단
                </span>
              )}
            </label>
          );
        })}
    </div>

    <div className="mt-3 text-sm font-bold text-amber-900">
      선택 {bulkDeleteIds.length}명 / 감축 필요{" "}
      {bulkReduction.reduceCount}명
    </div>

    {bulkDeleteIds.length !== bulkReduction.reduceCount && (
      <p className="mt-1 text-xs text-red-600">
        감축할 인원과 선택한 인원이 일치해야 합니다.
      </p>
    )}
  </div>
)}

                  </div>
                )}
                {showPersonForm && (
                  <div className="mt-5 rounded-xl bg-gray-50 p-5">
                    <PersonForm
                      person={personDraft}
                      setPerson={setPersonDraft}
                    />

                    <button
                      type="button"
                      onClick={savePerson}
                      className="
mr-3
rounded-lg
bg-blue-600
px-4 py-2
text-white
font-bold
"
                    >
                      저장
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowPersonForm(false)}
                      className="
rounded-lg
border
px-4 py-2
"
                    >
                      취소
                    </button>
                  </div>
                )}
                {selected.people && selected.people.length > 0 ? (
                  <div className="mt-5 space-y-3">
                    {selected.people
                      .filter((person) =>
                        person.name.includes(personSearch.trim()),
                      )
                      .map((person) => {
                        const originalIndex =
                          selected.people?.findIndex(
                            (p) => p.id === person.id,
                          ) ?? -1;

                        return (
                          <Fragment key={person.id}>
                            <PersonCard
                              person={person}
                              index={originalIndex}
                              totalPeople={selected.people?.length ?? 0}
                              openPersonId={openPersonId}
                              onToggle={(id) =>
                                setOpenPersonId(openPersonId === id ? null : id)
                              }
                              onMakePrimary={makePrimaryPerson}
                              onMoveUp={movePersonUp}
                              onMoveDown={movePersonDown}
                              onEdit={setEditPerson}
                              onDelete={deletePerson}
                              onUpload={uploadPersonPassport}
                              onPreview={setPreviewPassport}
                            />

                            {editPerson?.id === person.id && (
                              <fieldset disabled={savingPerson} className="mt-5 rounded-xl bg-blue-50 p-5">
                                <div className="mb-3 font-bold">
                                  예약자 수정
                                </div>

                                <div className="grid items-start gap-5 lg:grid-cols-2">
                                  <div className="min-w-0 rounded-xl border bg-white p-4">
                                    <div className="mb-3 font-bold">여권 사진</div>
                                    {editPerson.passport_image ? (
                                      failedPassportPreview === `${editPerson.id}:${editPerson.passport_image}` ? (
                                        <p role="status" className="py-8 text-center text-sm text-gray-600">
                                          사진을 불러오지 못했습니다. 예약 상세를 다시 열어 주세요.
                                        </p>
                                      ) : (
                                        <button
                                          type="button"
                                          className="block w-full rounded-lg text-left focus-visible:outline-2 focus-visible:outline-blue-600"
                                          onClick={() => setPreviewPassport(editPerson.passport_image)}
                                          aria-label={`${editPerson.name} 여권 사진 확대`}
                                        >
                                          <img
                                            key={`${editPerson.id}:${editPerson.passport_image}`}
                                            src={editPerson.passport_image}
                                            alt={`${editPerson.name} 여권`}
                                            className="max-h-[60vh] w-full rounded-lg object-contain"
                                            onError={() => setFailedPassportPreview(`${editPerson.id}:${editPerson.passport_image}`)}
                                          />
                                          <span className="mt-2 block text-center text-sm text-blue-700">
                                            사진을 누르면 크게 볼 수 있습니다.
                                          </span>
                                        </button>
                                      )
                                    ) : (
                                      <p className="py-8 text-center text-sm text-gray-500">
                                        등록된 여권 사진이 없습니다.
                                      </p>
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <PersonForm
                                      person={editPerson}
                                      setPerson={setEditPerson}
                                    />
                                  </div>
                                </div>

                                <div className="mt-4 flex flex-wrap gap-2">
                                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                                    <label className="flex cursor-pointer items-center gap-3">
                                      <input
                                        type="checkbox"
                                        checked={editPerson.is_guide ?? false}
                                        onChange={(e) =>
                                          setEditPerson({
                                            ...editPerson,
                                            is_guide: e.target.checked,
                                          })
                                        }
                                        className="h-5 w-5"
                                      />

                                      <div>
                                        <div className="font-bold text-amber-900">
                                          인솔자(FREE)
                                        </div>
                                        <div className="mt-1 text-xs text-amber-700">
                                          정산 시 판매금액과 현지비 계산에서
                                          제외됩니다.
                                        </div>
                                      </div>
                                    </label>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => updatePerson()}
                                    className="
                  rounded-lg
                  bg-blue-600
                  px-4
                  py-2
                  font-bold
                  text-white
                "
                                  >
                                    저장
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => updatePerson(true)}
                                    className="rounded-lg bg-blue-700 px-4 py-2 font-bold text-white disabled:opacity-50"
                                  >
                                    저장 후 다음 예약자 ▶
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setEditPerson(null)}
                                    className="
                  rounded-lg
                  border
                  px-4
                  py-2
                  font-bold
                "
                                  >
                                    취소
                                  </button>
                                </div>
                              </fieldset>
                            )}
                          </Fragment>
                        );
                      })}
                  </div>
                ) : (
                  <div className="mt-4 text-sm text-gray-400">
                    등록된 예약자가 없습니다.
                  </div>
                )}
              </div>
              <div className="mt-6 rounded-xl border p-5">
                <h3 className="mb-4 font-bold">📄 인보이스</h3>

                <p className="mb-5 text-sm text-gray-500">
                  예약 정보를 이용하여 여행사 인보이스를 생성합니다.
                </p>

                <button
                  type="button"
                  onClick={() => setShowInvoiceModal(true)}
                  className="
      w-full
      rounded-xl
      bg-indigo-600
      py-3
      font-bold
      text-white
      transition
      hover:bg-indigo-700
    "
                >
                  📄 인보이스 생성
                </button>
              </div>

              {/* 기타상품 여행계약서 */}
              {!selected.departure_id && (
                <div className="mt-6 rounded-xl border p-5">
                  <h3 className="mb-4 font-bold">📑 여행계약서</h3>

                  <p className="mb-5 text-sm text-gray-500">
                    기타 상품 예약에 대한 국외여행 계약서를 생성합니다.
                  </p>

                  <button
                    type="button"
                    onClick={() => setShowContractModal(true)}
                    className="
        w-full
        rounded-xl
        bg-slate-700
        py-3
        font-bold
        text-white
        transition
        hover:bg-slate-800
      "
                  >
                    📑 여행계약서 생성
                  </button>
                </div>
              )}

              {/* 문의내용 */}

              {/* 문의내용 */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-black text-gray-900">📝 고객 문의</h3>

                  {!isEditingMessage && (
                    <button
                      type="button"
                      onClick={() => {
                        setMessageDraft(selected.message || "");
                        setIsEditingMessage(true);
                      }}
                      className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-bold text-blue-700 hover:bg-blue-100"
                    >
                      ✏️ 수정
                    </button>
                  )}
                </div>

                {isEditingMessage ? (
                  <div>
                    <textarea
                      value={messageDraft}
                      onChange={(e) => setMessageDraft(e.target.value)}
                      placeholder="고객 문의 내용을 입력해주세요."
                      rows={5}
                      className="min-h-32 w-full resize-y rounded-2xl border border-blue-300 bg-white p-5 text-sm leading-7 outline-none focus:border-blue-600"
                    />

                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={savingMessage}
                        onClick={() => {
                          setMessageDraft(selected.message || "");
                          setIsEditingMessage(false);
                        }}
                        className="rounded-xl border px-5 py-2 text-sm font-bold text-gray-600 disabled:opacity-50"
                      >
                        취소
                      </button>

                      <button
                        type="button"
                        disabled={savingMessage}
                        onClick={() => void saveMessage()}
                        className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {savingMessage ? "저장 중..." : "💾 저장"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="min-h-32 whitespace-pre-wrap rounded-2xl border p-5 text-sm leading-7 text-gray-700">
                    {selected.message || "문의내용 없음"}
                  </div>
                )}
              </div>

              {/* 메모 */}
              <div>
                <label
                  className="
      mb-3 block
      font-black
      text-gray-900
    "
                >
                  📌 상담 메모
                </label>

                <textarea
                  id="reservation-admin-memo"
                  value={memoDraft}
                  onChange={(event) => setMemoDraft(event.target.value)}
                  placeholder={`예)
07/14 전화 상담
- 여권 확인 완료
- 2명 예약 예정
- 입금 대기
- 고객 요청사항 입력`}
                  rows={8}
                  className="
      w-full
      resize-y
      rounded-2xl
      border
      border-gray-200
      bg-gray-50
      p-5
      text-sm
      leading-7
      outline-none
      transition
      focus:border-gray-900
      focus:bg-white
    "
                />

                {/* 버튼 영역 */}
                <div className="mt-4 space-y-3">
                  {/* 첫 번째 줄 */}
                  <div className="flex flex-wrap justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => void savePassportInfo()}
                      className="
          whitespace-nowrap
          rounded-xl
          bg-blue-600
          w-[145px]
h-[50px]
          font-bold
          text-white
        "
                    >
                      여권 정보 저장
                    </button>

                    <button
                      type="button"
                      onClick={() => void saveMemo()}
                      disabled={savingId === selected.id}
                      className="
          whitespace-nowrap
          rounded-xl
          bg-gray-900
          w-[145px]
h-[50px]
          font-bold
          text-white
        "
                    >
                      {savingId === selected.id ? "저장중..." : "메모 저장"}
                    </button>

                    <button
                      type="button"
                      onClick={() => void downloadExcel()}
                      className="
          whitespace-nowrap
          rounded-xl
          bg-emerald-600
          w-[145px]
h-[50px]
          text-sm
          font-bold
          text-white
          hover:bg-emerald-700
        "
                    >
                      📥 엑셀 다운로드
                    </button>
                  </div>

                  <input
                    id="itinerary-file-input"
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setItineraryFile(file);

                      if (file && selected?.itinerary_file) {
                        void uploadItinerary(file);
                      }
                    }}
                  />

                  {/* 두 번째 줄 */}
                  <div className="flex flex-wrap justify-end gap-3">
                    {selected.itinerary_file ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void viewItinerary()}
                          className="
              whitespace-nowrap
              rounded-xl
              bg-amber-500
              w-[145px]
h-[50px]
              text-sm
              font-bold
              text-white
              hover:bg-amber-600
            "
                        >
                          📄 일정표 보기
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            document
                              .getElementById("itinerary-file-input")
                              ?.click()
                          }
                          className="
              whitespace-nowrap
              rounded-xl
              border
              border-amber-500
              w-[145px]
h-[50px]
              text-sm
              font-bold
              text-amber-700
              hover:bg-amber-50
            "
                        >
                          🔄 일정표교체
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteItinerary()}
                          className="
    h-[50px]
    w-[145px]
    whitespace-nowrap
    rounded-xl
    border
    border-red-300
    text-sm
    font-bold
    text-red-600
    hover:bg-red-50
  "
                        >
                          🗑 일정표 삭제
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (itineraryFile) {
                            void uploadItinerary();
                          } else {
                            document
                              .getElementById("itinerary-file-input")
                              ?.click();
                          }
                        }}
                        className="
            whitespace-nowrap
            rounded-xl
            bg-amber-500
            w-[145px]
h-[50px]
            text-sm
            font-bold
            text-white
            hover:bg-amber-600
          "
                      >
                        {itineraryFile
                          ? `📤 ${itineraryFile.name} 업로드`
                          : "📎 일정표 선택"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={closeDetail}
                      className="
          whitespace-nowrap
          rounded-xl
          border
          w-[145px]
h-[50px]
          font-bold
        "
                    >
                      닫기
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {previewPassport && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewPassport(null)}
        >
          <div
            className="relative max-h-[95vh] max-w-[95vw]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPassport(null)}
              className="
          absolute
          -top-4
          -right-4
          rounded-full
          bg-white
          px-3
          py-2
          text-lg
          font-bold
          shadow-lg
        "
            >
              ✕
            </button>

            <img
              src={previewPassport}
              alt="여권"
              className="max-h-[90vh] max-w-[90vw] rounded-lg shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* 전자입국신고서 / Q-CODE 업무창 */}
      {travelDocumentModal && selected && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black">
                {travelDocumentModal === "entry"
                  ? "🛂 전자입국신고서"
                  : "🩺 Q-CODE"}
              </h2>

              <button
                type="button"
                onClick={() => setTravelDocumentModal(null)}
                className="text-xl text-gray-400 hover:text-black"
              >
                ✕
              </button>
            </div>

            <p className="mt-3 text-sm text-gray-500">
              공식 홈페이지에서 작성을 완료한 뒤 결과 파일을 등록하세요.
            </p>

            <div className="mt-6 space-y-3">
              {/* 공식 홈페이지 */}
              <button
                type="button"
                onClick={() => {
                  const url =
                    travelDocumentModal === "entry"
                      ? selectedProduct?.entry_declaration_url
                      : selectedProduct?.qcode_url;

                  if (!url) {
                    alert("등록된 공식 홈페이지 주소가 없습니다.");
                    return;
                  }

                  window.open(url, "_blank", "noopener,noreferrer");
                }}
                className="w-full rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 font-bold text-blue-700 hover:bg-blue-100"
              >
                🌐 작성 홈페이지 열기 ↗
              </button>

              {activeTravelDocumentFile ? (
                <>
                  <button
                    type="button"
                    onClick={() => void viewTravelDocument(travelDocumentModal)}
                    className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white hover:bg-indigo-700"
                  >
                    📄 등록 파일 보기
                  </button>

                  <label
                    className={`
          block w-full cursor-pointer
          rounded-xl bg-gray-900
          px-4 py-3
          text-center font-bold text-white
          hover:bg-black
          ${travelDocumentUploading ? "pointer-events-none opacity-50" : ""}
        `}
                  >
                    {travelDocumentUploading
                      ? "🔄 파일 변경 중..."
                      : "🔄 파일 변경"}

                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(event) => void uploadTravelDocument(event)}
                      disabled={travelDocumentUploading}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={travelDocumentUploading}
                    onClick={() =>
                      void deleteTravelDocument(travelDocumentModal)
                    }
                    className="w-full rounded-xl border border-red-200 bg-red-50 px-4 py-3 font-bold text-red-600 hover:bg-red-100 disabled:opacity-50"
                  >
                    🗑 파일 삭제
                  </button>
                </>
              ) : (
                <label
                  className={`
        block w-full cursor-pointer
        rounded-xl bg-gray-900
        px-4 py-3
        text-center font-bold text-white
        hover:bg-black
        ${travelDocumentUploading ? "pointer-events-none opacity-50" : ""}
      `}
                >
                  {travelDocumentUploading
                    ? "📎 파일 등록 중..."
                    : "📎 완료 파일 등록"}

                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(event) => void uploadTravelDocument(event)}
                    disabled={travelDocumentUploading}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <button
              type="button"
              onClick={() => setTravelDocumentModal(null)}
              className="mt-4 w-full rounded-xl border px-4 py-3 font-semibold text-gray-600 hover:bg-gray-50"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      <InvoiceModal
        open={showInvoiceModal}
        onClose={() => setShowInvoiceModal(false)}
        reservation={selected}
        onGenerated={() => void markInvoiceDone()}
      />

      <TravelContractModal
        open={showContractModal}
        onClose={() => setShowContractModal(false)}
        reservation={selected}
      />
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div
      className="
      rounded-3xl
      bg-white
      p-6
      shadow-sm
      border border-gray-100
      transition
      hover:-translate-y-1
      hover:shadow-lg
      "
    >
      <p className="text-sm font-semibold text-gray-500">{label}</p>

      <div className="mt-4 flex items-end justify-between">
        <p className="text-4xl font-black text-gray-900">
          {value.toLocaleString()}
        </p>

        <div
          className="
          flex h-10 w-10
          items-center justify-center
          rounded-full
          bg-gray-100
          text-lg
          "
        >
          📌
        </div>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-semibold text-gray-900">
        {value || "-"}
      </p>
    </div>
  );
}
export default function ReservationsPage() {
  return (
    <Suspense fallback={<div>불러오는 중...</div>}>
      <ReservationsContent />
    </Suspense>
  );
}
