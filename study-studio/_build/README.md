# 공부 스튜디오 — 스타일 빌드 방법

`../styles.css`는 Tailwind CSS **3.4**로 `../index.html`을 스캔해 만든 결과 파일입니다.
CDN을 쓰지 않기 때문에 인터넷이 없어도 화면 모양이 그대로 나오고, 내려받는 양도 적습니다.

`index.html`에서 클래스(예: `text-[15px]`, `bg-[#FFF3C4]`)를 고치거나 새로 쓰면
아래 명령으로 `styles.css`를 다시 만들어 주세요. 그러지 않으면 새 클래스가 화면에 적용되지 않습니다.

```bash
cd study-studio/_build
npm install tailwindcss@3.4.17
npx tailwindcss -c tailwind.config.js -i src.css -o ../styles.css --minify
```

- `tailwind.config.js`의 `content`는 `../index.html` 하나만 봅니다.
- 이 폴더의 파일은 화면에 쓰이지 않고, 빌드 방법을 남겨 두기 위한 것입니다.
