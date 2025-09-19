// src/components/EmulatorJSPlayer.tsx
//https://www.emu-land.net/en/arcade/mame/roms
/*
https://www.emulatorjs.com/core/arcade.html

<div style="width:640px;height:480px;max-width:100%">
  <div id="game"></div>
</div>
<script type="text/javascript">
    EJS_player = '#game';
    EJS_biosUrl = ''; // Url to Bios file
    EJS_gameParentUrl = ''; // Url to Parent Rom file
    EJS_gameUrl = ''; // Url to Game rom
    EJS_core = 'arcade';
</script>
<script src="https://www.emulatorjs.com/loader.js"></script>

 */
import { useEffect, useMemo, useRef, useState } from "react";

type Props = {
  core?: string; // ex) 'mame0.243', 'nes', 'snes', ...
  gameUrl?: string; // 정적 ROM URL (public/ 또는 CDN)
  gameParentUrl?: string; // parent set zip (필요 시)
  lightgun?: boolean;
  className?: string;
  style?: React.CSSProperties;
};

/** "나 window.EJS_player, window.EJS_core 같은 거 쓸 건데, 오류 내지 마!"
@ window란?
@ 웹 브라우저에서 window는 **전역 객체(global object)**예요.
@ 모든 탭, alert, console, document 등도 window 아래에 있음.
@ 그런데 TypeScript는 엄격해요. TypeScript는 기본적으로 window.EJS_player 같은 건 정의돼 있지 않다고 생각하기 때문에: ❗ “EJS_player 같은 속성은 없는 걸로 아는데요?” 라고 오류를 냅니다.
@ 그래서 declare global + interface Window를 써요. 이건 TypeScript에게 "나 window 안에 이런 속성들 쓸 거야. 걱정 말고 허용해줘."
 */
declare global {
  interface Window {
    EJS_player?: string;
    EJS_core?: string;
    EJS_gameUrl?: string;
    EJS_gameParentUrl?: string;
    EJS_lightgun?: boolean;
  }
}

export default function EmulatorJSPlayer({
  core = "mame0.243",
  gameUrl,
  gameParentUrl = "",
  lightgun = false,
  className,
  style,
}: Props) {
  /** 이건 div DOM 요소를 직접 조작하기 위한 변수예요. 
*@ 쉽게 말해, div ref={containerRef} 로 연결된 HTML 요소를 JS에서 직접 만질 수 있게 해줌. 
@ 여기에 에뮬레이터 iframe이 들어가게 돼요 
@ 예시: < div ref={containerRef}>여기에 iframe이 들어옴< /div>
*/
  const containerRef = useRef<HTMLDivElement>(null);

  /**나중에 document.createElement("script")로 만든 <script>를 삭제하거나 제어할 수 있도록 저장하는 변수예요.
   *@ scriptRef.current.remove() 로 나중에 정리할 수 있음. */
  const scriptRef = useRef<HTMLScriptElement | null>(null);

  /**
   * 이건 고유한 ID 문자열을 생성해서 재사용하기 위한 코드예요.
@ 예를 들어 ejs-container-a2r98j 같은 식으로 무작위 ID를 만들어요.
@ 이걸 < div id={playerId}>에 넣어두고,
@ window.EJS_player = "#ejs-container-a2r98j"로 알려주는 거예요.
@ 즉, "에뮬레이터야! 이 ID에 해당하는 div에 게임을 띄워줘!" 하는 역할이에요.
   */
  const playerId = useMemo(
    () => `ejs-container-${Math.random().toString(36).slice(2)}`,
    []
  );
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  // 업로드 파일 핸들러 (선택 사항)
  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    const url = URL.createObjectURL(f);
    setBlobUrl(url); // 이 값이 바뀌면 useEffect가 새로 로드
  }

  // 실제로 loader.js를 불러와 실행
  useEffect(() => {
    const target = containerRef.current;
    if (!target) return;

    // 이전 인스턴스 정리
    function cleanup() {
      if (scriptRef.current) {
        scriptRef.current.remove();
        scriptRef.current = null;
      }
      // emulatorjs가 만든 iframe 제거
      //@ts-ignore
      target.innerHTML = "";
      // 전역 변수 정리
      delete window.EJS_player;
      delete window.EJS_core;
      delete window.EJS_gameUrl;
      delete window.EJS_gameParentUrl;
      delete window.EJS_lightgun;
    }

    cleanup();

    // 1) 전역 변수 세팅 (loader.js가 이것들을 읽어서 부팅)
    window.EJS_player = `#${playerId}`;
    window.EJS_core = core;
    window.EJS_gameUrl = blobUrl || gameUrl || ""; // 업로드가 있으면 그걸 우선
    window.EJS_gameParentUrl = gameParentUrl || "";
    window.EJS_lightgun = !!lightgun;

    // 2) 스크립트 주입
    /**
     * <script src="https://www.emulatorjs.com/loader.js"></script>
     * @ 이게
     * @ public/
    @ ├─ loader.js         ← JS 런처
    @ ├─ cores/
    @ │   ├─ mame0.243/
    @ │   │   ├─ core.wasm      ← 실제 에뮬레이터 실행 파일 (WASM)
    @ │   │   └─ ...           
    @ 이런 구조로 만들어줌  
     */
    const s = document.createElement("script");
    s.src = "https://www.emulatorjs.com/loader.js";
    s.async = true;
    s.onload = () => {
      // 로드 완료 후 별도 콜백은 필요 없음 (자동 부팅)
      // 주의: 오디오는 사용자 상호작용 이후에 활성화될 수 있습니다.
    };
    s.onerror = () => {
      console.error("[EmulatorJS] loader.js 로드 실패");
    };
    document.body.appendChild(s);
    scriptRef.current = s;

    // 언마운트/변경 시 정리
    return () => {
      cleanup();
    };
    // core, gameUrl, blobUrl, gameParentUrl, lightgun이 바뀔 때마다 재로딩
  }, [core, gameUrl, gameParentUrl, lightgun, blobUrl, playerId]);

  return (
    <div className={className} style={style}>
      {/* 이 div 안에 emulatorjs가 iframe을 생성합니다 
      id={playerId}
      이 <div>의 고유한 id 값을 줘요.
      예: ejs-container-8f9d7a
      이 ID를 window.EJS_player = "#ejs-container-8f9d7a" 에서 사용함 → 이 div에 게임을 넣어줘!

      ref={containerRef}
      이 <div>를 JS에서 직접 조작하려고 연결해놓은 거예요.
      이걸 이용해서 나중에 안에 있는 iframe을 지우거나 넣을 수 있어요.
      */}
      <div
        id={playerId}
        ref={containerRef}
        style={{
          width: "100%",
          aspectRatio: "16 / 9", // 4:3 화면비 (원하면 16/9로)
          background: "#000",
          position: "relative",
        }}
      />
      {/* 파일 업로드 UI (원하면 숨겨도 됨) 
      <div
        style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center" }}
      >
        <input
          type="file"
          accept=".zip,.nes,.sfc,.gba,.bin,.iso"
          onChange={handleFile}
        />
        <small>로컬 ROM 업로드(Blob URL). ※ 저작권 유의</small>
      </div>
      */}
    </div>
  );
}
