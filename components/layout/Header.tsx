"use client";

import Link from "next/link";

const menus = [
  { name: "HOME", href: "/" },
  { name: "장가계 2027", href: "/zhangjiajie-2027" },
  { name: "백두산 2027", href: "/baekdu-2027" },
  { name: "푸꾸옥", href: "/phuquoc" },
  { name: "하문", href: "/xiamen" },
  { name: "말레이시아", href: "/malaysia" },
  { name: "계림", href: "/guilin" },
  { name: "상해·항주·주가각", href: "/shanghai" },
  { name: "여행갤러리", href: "/gallery" },
  { name: "예약문의", href: "/reservation" },
  { name: "관리자", href: "/admin" },
];

export default function Header({ solid = false }: { solid?: boolean }) {
  return (
    <header className={`fixed top-0 left-0 z-50 w-full ${solid ? "bg-slate-900/95" : "bg-transparent"}`}>
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-8">
        <div className="text-white text-xl tracking-[8px]">{/* Logo */}</div>

        <nav className="hidden gap-4 xl:gap-7 lg:flex">
          {menus.map((menu) => (
            <Link
              key={menu.name}
              href={menu.href}
              className="text-sm font-medium tracking-widest text-white hover:text-yellow-400 transition"
            >
              {menu.name}
            </Link>
          ))}
        </nav>
        <nav aria-label="모바일 메뉴" className="flex flex-wrap justify-end gap-x-4 gap-y-2 text-sm font-semibold text-white lg:hidden">
          <Link href="/">HOME</Link>
          <Link href="/zhangjiajie-2027">장가계 2027</Link>
          <Link href="/baekdu-2027">백두산 2027</Link>
          <Link href="/reservation">예약문의</Link>
        </nav>
      </div>
    </header>
  );
}
