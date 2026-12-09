"use client";

import { useState } from "react";
import { baekdu2027Courses } from "@/data/baekdu-2027";

type Course = "3박4일" | "4박5일";
type PhuquocCourse = "premium" | "quality" | "value" | "golf";
type GuilinCourse =
  | "guilin3N5D"
  | "guilin4N6D"
  | "chenzhou3N5D"
  | "chenzhou4N6D";
type XiamenCourse =
  | "value3"
  | "premium3"
  | "golf3"
  | "value4"
  | "premium4"
  | "wuyishan4"
  | "golf4";
type Props = {
  product: string;
};
type ShareMode = "email" | "link";

export default function ItineraryEmailButton({ product }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [shareMode, setShareMode] = useState<ShareMode>("email");
  const [companyName, setCompanyName] = useState("");
  const [managerName, setManagerName] = useState("");
  const [phone, setPhone] = useState("");
  const [etc, setEtc] = useState("");
  const [course, setCourse] = useState<Course>("3박4일");
  const [phuquocCourse, setPhuquocCourse] = useState<PhuquocCourse>("premium");
  const [guilinCourse, setGuilinCourse] = useState<GuilinCourse>("guilin3N5D");
  const [xiamenCourse, setXiamenCourse] = useState<XiamenCourse>("premium3");

  const [baekdu2027Course, setBaekdu2027Course] = useState("standard3");

  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");

  const sendEmail = async () => {
    if (!email.trim()) {
      setMessage("받는 분 이메일을 입력해주세요.");
      return;
    }

    if (!companyName.trim()) {
      setMessage("보내는 회사명을 입력해주세요.");
      return;
    }

    if (!managerName.trim()) {
      setMessage("담당자명을 입력해주세요.");
      return;
    }

    if (!phone.trim()) {
      setMessage("연락처를 입력해주세요.");
      return;
    }

    try {
      setSending(true);
      setMessage("");

      const response = await fetch("/api/send-itinerary", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          companyName: companyName.trim(),
          managerName: managerName.trim(),
          phone: phone.trim(),
          etc: etc.trim(),
          course,
          product,
          phuquocCourse,
          guilinCourse,
          xiamenCourse,
          baekdu2027Course,
        }),
      });
      const openSharePanel = (mode: ShareMode) => {
        setMessage("");

        if (isOpen && shareMode === mode) {
          setIsOpen(false);
          return;
        }

        setShareMode(mode);
        setIsOpen(true);
      };

      const copyItineraryLink = async () => {
        let selectedCourse = "";

        if (product === "baekdu-2027") {
          selectedCourse = baekdu2027Course;
        } else if (product === "phuquoc") {
          selectedCourse = phuquocCourse;
        } else if (product === "guilin") {
          selectedCourse = guilinCourse;
        } else if (product === "xiamen") {
          selectedCourse = xiamenCourse;
        } else {
          selectedCourse = course === "4박5일" ? "4n5d" : "3n4d";
        }

        const url = `${window.location.origin}/share/${product}/${selectedCourse}`;

        try {
          await navigator.clipboard.writeText(url);
          setMessage("일정 링크가 복사되었습니다. 🔗");
        } catch {
          setMessage(url);
        }
      };
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "메일 발송에 실패했습니다.");
      }

      setMessage("메일을 발송했습니다. 📧");
    } catch (error) {
      console.error(error);

      setMessage(
        error instanceof Error ? error.message : "메일 발송에 실패했습니다.",
      );
    } finally {
      setSending(false);
    }
  };

  const openSharePanel = (mode: ShareMode) => {
    setMessage("");

    if (isOpen && shareMode === mode) {
      setIsOpen(false);
      return;
    }

    setShareMode(mode);
    setIsOpen(true);
  };

  const copyItineraryLink = async () => {
    let selectedCourse = "";

    if (product === "baekdu-2027") {
          selectedCourse = baekdu2027Course;
        } else if (product === "phuquoc") {
      selectedCourse = phuquocCourse;
    } else if (product === "guilin") {
      selectedCourse = guilinCourse;
    } else if (product === "xiamen") {
      selectedCourse = xiamenCourse;
    } else {
      selectedCourse = course === "4박5일" ? "4n5d" : "3n4d";
    }

    const url = `${window.location.origin}/share/${product}/${selectedCourse}`;

    try {
      await navigator.clipboard.writeText(url);
      setMessage("일정 링크가 복사되었습니다. 🔗");
    } catch {
      setMessage(url);
    }
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => openSharePanel("email")}
          className={`rounded-2xl border px-5 py-4 font-bold shadow-sm transition ${
            isOpen && shareMode === "email"
              ? "border-[#b88a44] bg-[#b88a44] text-white"
              : "bg-white hover:bg-gray-50"
          }`}
        >
          📧 일정표 메일로 보내기
        </button>

        <button
          type="button"
          onClick={() => openSharePanel("link")}
          className={`rounded-2xl border px-5 py-4 font-bold shadow-sm transition ${
            isOpen && shareMode === "link"
              ? "border-[#b88a44] bg-[#b88a44] text-white"
              : "bg-white hover:bg-gray-50"
          }`}
        >
          🔗 일정 링크 생성하기
        </button>
      </div>

      {isOpen && (
        <div className="mt-3 rounded-2xl border bg-white p-5 shadow-sm">
          <div className="mb-5">
            <div className="font-bold">
              {shareMode === "email"
                ? "📧 일정표 메일 보내기"
                : "🔗 일정 링크 생성하기"}
            </div>

            <p className="mt-1 text-sm text-gray-500">
              {shareMode === "email"
                ? "고객에게 여행 일정표를 이메일로 보내세요."
                : "공유할 여행 일정을 선택한 후 링크를 복사하세요."}
            </p>
          </div>

          {shareMode === "email" && (
            <>
              <div className="grid gap-3 md:grid-cols-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="받는 분 이메일"
                  className="rounded-xl border px-4 py-3 outline-none focus:border-blue-500"
                />

                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="보내는 회사명"
                  className="rounded-xl border px-4 py-3 outline-none focus:border-blue-500"
                />

                <input
                  type="text"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  placeholder="담당자명"
                  className="rounded-xl border px-4 py-3 outline-none focus:border-blue-500"
                />

                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="연락처"
                  className="rounded-xl border px-4 py-3 outline-none focus:border-blue-500"
                />
              </div>

              <textarea
                value={etc}
                onChange={(e) => setEtc(e.target.value)}
                placeholder="기타사항 (예: 요청하신 1월 13일 출발은 1인 1,290,000원입니다.)"
                rows={2}
                className="mt-3 w-full resize-none rounded-xl border px-4 py-3 outline-none focus:border-blue-500"
              />
            </>
          )}

          <div className="mt-6">
            <div className="mb-3 text-sm font-bold text-[#5f4a2f]">
              {shareMode === "email"
                ? "보내실 일정을 선택해주세요."
                : "공유할 일정을 선택해주세요."}
            </div>

            {product === "baekdu-2027" ? (
              <div className="grid gap-3 md:grid-cols-3">
                {baekdu2027Courses.map(item => <button key={item.key} type="button" onClick={() => setBaekdu2027Course(item.key)}
                  className={`rounded-xl border px-4 py-3 font-bold ${baekdu2027Course === item.key ? "bg-[#b88a44] text-white" : "bg-[#faf8f4] text-[#5f4a2f]"}`}>
                  {item.label}
                </button>)}
              </div>
            ) : product === "phuquoc" ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { key: "premium", label: "고품격" },
                  { key: "quality", label: "품격" },
                  { key: "value", label: "실속" },
                  { key: "golf", label: "골프" },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setPhuquocCourse(item.key as PhuquocCourse)}
                    className={`rounded-xl border px-4 py-3 font-bold transition ${
                      phuquocCourse === item.key
                        ? "border-[#b88a44] bg-[#b88a44] text-white shadow-sm"
                        : "border-[#ddd3c4] bg-[#faf8f4] text-[#5f4a2f] hover:border-[#b88a44] hover:bg-[#f7f3ec]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : product === "guilin" ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-[#e5dccf] bg-[#faf8f4] p-4">
                  <div className="mb-3 text-center text-sm font-bold text-[#8b6b3f]">
                    계림
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGuilinCourse("guilin3N5D")}
                      className={`rounded-xl border px-3 py-3 font-bold transition ${
                        guilinCourse === "guilin3N5D"
                          ? "border-[#b88a44] bg-[#b88a44] text-white shadow-sm"
                          : "border-[#ddd3c4] bg-white text-[#5f4a2f] hover:border-[#b88a44]"
                      }`}
                    >
                      3박5일
                    </button>

                    <button
                      type="button"
                      onClick={() => setGuilinCourse("guilin4N6D")}
                      className={`rounded-xl border px-3 py-3 font-bold transition ${
                        guilinCourse === "guilin4N6D"
                          ? "border-[#b88a44] bg-[#b88a44] text-white shadow-sm"
                          : "border-[#ddd3c4] bg-white text-[#5f4a2f] hover:border-[#b88a44]"
                      }`}
                    >
                      4박6일
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#e5dccf] bg-[#faf8f4] p-4">
                  <div className="mb-3 text-center text-sm font-bold text-[#8b6b3f]">
                    천저우
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGuilinCourse("chenzhou3N5D")}
                      className={`rounded-xl border px-3 py-3 font-bold transition ${
                        guilinCourse === "chenzhou3N5D"
                          ? "border-[#b88a44] bg-[#b88a44] text-white shadow-sm"
                          : "border-[#ddd3c4] bg-white text-[#5f4a2f] hover:border-[#b88a44]"
                      }`}
                    >
                      3박5일
                    </button>

                    <button
                      type="button"
                      onClick={() => setGuilinCourse("chenzhou4N6D")}
                      className={`rounded-xl border px-3 py-3 font-bold transition ${
                        guilinCourse === "chenzhou4N6D"
                          ? "border-[#b88a44] bg-[#b88a44] text-white shadow-sm"
                          : "border-[#ddd3c4] bg-white text-[#5f4a2f] hover:border-[#b88a44]"
                      }`}
                    >
                      4박6일
                    </button>
                  </div>
                </div>
              </div>
            ) : product === "xiamen" ? (
              <div className="space-y-3">
                {/* 3박5일 */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[
                    //{ key: "value3", label: "실속 3박5일" },
                    { key: "premium3", label: "고품격 3박5일" },
                    { key: "golf3", label: "골프 3박5일" },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setXiamenCourse(item.key as XiamenCourse)}
                      className={`rounded-xl border px-4 py-3 font-bold transition ${
                        xiamenCourse === item.key
                          ? "border-[#b88a44] bg-[#b88a44] text-white shadow-sm"
                          : "border-[#ddd3c4] bg-[#faf8f4] text-[#5f4a2f] hover:border-[#b88a44] hover:bg-[#f7f3ec]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {/* 4박6일 */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    //{ key: "value4", label: "실속 4박6일" },
                    { key: "premium4", label: "고품격 4박6일" },
                    { key: "guanzhishan4", label: "고품격 관지산 4박6일" },
                    { key: "wuyishan4", label: "고품격 무이산 4박6일" },
                    { key: "golf4", label: "골프 4박6일" },
                  ]
                    .filter((item) => item.key !== "premium4")
                    .map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          setXiamenCourse(item.key as XiamenCourse)
                        }
                        className={`rounded-xl border px-4 py-3 font-bold transition ${
                          xiamenCourse === item.key
                            ? "border-[#b88a44] bg-[#b88a44] text-white shadow-sm"
                            : "border-[#ddd3c4] bg-[#faf8f4] text-[#5f4a2f] hover:border-[#b88a44] hover:bg-[#f7f3ec]"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCourse("3박4일")}
                  className={`rounded-xl border px-4 py-3 font-bold transition ${
                    course === "3박4일"
                      ? "border-[#b88a44] bg-[#b88a44] text-white shadow-sm"
                      : "border-[#ddd3c4] bg-[#faf8f4] text-[#5f4a2f] hover:border-[#b88a44]"
                  }`}
                >
                  3박4일
                </button>

                <button
                  type="button"
                  onClick={() => setCourse("4박5일")}
                  className={`rounded-xl border px-4 py-3 font-bold transition ${
                    course === "4박5일"
                      ? "border-[#b88a44] bg-[#b88a44] text-white shadow-sm"
                      : "border-[#ddd3c4] bg-[#faf8f4] text-[#5f4a2f] hover:border-[#b88a44]"
                  }`}
                >
                  4박5일
                </button>
              </div>
            )}
          </div>
          {shareMode === "email" ? (
            <button
              type="button"
              onClick={sendEmail}
              disabled={sending}
              className="mt-5 w-full rounded-xl bg-blue-600 px-5 py-3 font-bold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {sending ? "발송 중..." : "📧 일정표 메일 보내기"}
            </button>
          ) : (
            <button
              type="button"
              onClick={copyItineraryLink}
              className="mt-5 w-full rounded-xl bg-[#b88a44] px-5 py-3 font-bold text-white transition hover:bg-[#a77a35]"
            >
              🔗 선택한 일정 링크 복사하기
            </button>
          )}

          {message && (
            <div className="mt-3 text-center text-sm text-gray-600">
              {message}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
