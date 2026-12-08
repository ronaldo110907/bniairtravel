"use client";

import { useState } from "react";
import JSZip from "jszip";

type ZipAsset = {
  title: string;
  src: string;
  folder?: string;
};

type Props = {
  files: ZipAsset[];
  filename: string;
  label?: string;
  className?: string;
};

export default function PartnerZipDownload({
  files,
  filename,
  label = "전체 다운로드 (ZIP)",
  className,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);

  async function handleDownload() {
    if (loading || files.length === 0) return;

    setLoading(true);
    setProgress(0);

    const zip = new JSZip();
    const failed: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];

        try {
          const response = await fetch(file.src);

          if (!response.ok) {
            throw new Error("파일 불러오기 실패");
          }

          const blob = await response.blob();

          const pathname = new URL(
            file.src,
            window.location.origin
          ).pathname;

          const extension =
            pathname.match(/\.([a-zA-Z0-9]+)$/)?.[1] || "jpg";

          const safeTitle = file.title.replace(
            /[\\/:*?"<>|]/g,
            "_"
          );

          const fileName = `${String(i + 1).padStart(2, "0")}_${safeTitle}.${extension}`;

          if (file.folder) {
            zip.folder(file.folder)?.file(fileName, blob);
          } else {
            zip.file(fileName, blob);
          }
        } catch {
          failed.push(file.title);
        }

        setProgress(
          Math.round(((i + 1) / files.length) * 100)
        );
      }

      if (failed.length === files.length) {
        alert("다운로드할 수 있는 자료가 없습니다.");
        return;
      }

      if (failed.length > 0) {
        zip.file(
          "다운로드_누락자료.txt",
          failed.join("\n")
        );
      }

      const content = await zip.generateAsync({
        type: "blob",
      });

      const url = URL.createObjectURL(content);
      const link = document.createElement("a");

      link.href = url;
      link.download = `${filename}.zip`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);

      if (failed.length > 0) {
        alert(
          `${failed.length}개 자료를 제외하고 다운로드했습니다. 압축파일 내 누락자료 목록을 확인해 주세요.`
        );
      }
    } catch {
      alert("압축파일 생성 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
      setProgress(0);
    }
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={loading || files.length === 0}
      className={
        className ??
        "rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
      }
    >
      {loading
        ? progress === 100
          ? "압축파일 생성 중..."
          : `자료 수집 중... ${progress}%`
        : `↓ ${label}`}
    </button>
  );
}
