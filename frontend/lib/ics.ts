// 신청 마감일을 아이폰/구글 캘린더에 넣는 .ics 파일 만들기 (서버 없이 기기에서 생성)
export interface IcsTask { key: string; title: string; date: string; due: string | null; detail?: string; status?: string }

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const ymd = (d: string) => d.replace(/-/g, "");
const nextDay = (d: string) => {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
};
// 75자 넘는 줄 접기(RFC 5545)
const fold = (line: string) => {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 73) {
      out.push(cur);
      cur = " " + ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
};

/** 마감일이 있고 아직 끝내지 않은 항목만, 7일 전·1일 전·당일 아침 9시 알림 */
export function deadlineTasks<T extends IcsTask>(tasks: T[], today: string): T[] {
  return tasks.filter((t) => t.due && t.status !== "done" && t.due >= today).sort((a, b) => (a.due! < b.due! ? -1 : 1));
}

export function buildIcs(tasks: IcsTask[], appUrl: string): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//family-benefit-optimizer//KO", "CALSCALE:GREGORIAN", "X-WR-CALNAME:출산·육아 지원금 마감"];
  for (const t of tasks) {
    const due = t.due!;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${t.key.replace(/[^\w.-]/g, "_")}-due@fbo`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(due)}`,
      `DTEND;VALUE=DATE:${ymd(nextDay(due))}`,
      fold(`SUMMARY:${esc(`⏰ 마감: ${t.title}`)}`),
      fold(`DESCRIPTION:${esc(`${t.detail ? t.detail + "\n" : ""}시작 가능: ${t.date}\n놓치면 받을 수 없는 지원일 수 있어요. 신청 방법·서류: ${appUrl}`)}`),
      "TRANSP:TRANSPARENT",
    );
    for (const [trig, label] of [["-P6DT15H", "7일 전"], ["-PT15H", "하루 전"], ["PT9H", "오늘 마감"]]) {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `TRIGGER:${trig}`, fold(`DESCRIPTION:${esc(`${label}: ${t.title}`)}`), "END:VALARM");
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export async function saveIcs(ics: string, filename = "fbo-deadlines.ics") {
  await saveFile(new File([ics], filename, { type: "text/calendar" }), "지원금 마감 일정");
}

/** 파일 저장: 아이폰 홈화면 앱(standalone)은 다운로드가 막히는 경우가 있어 공유 시트 우선 */
export async function saveFile(file: File, title: string, preferShare = false) {
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  const standalone = typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone);
  if ((standalone || preferShare) && nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch (e: any) {
      if (e?.name === "AbortError") return; // 사용자가 취소
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
