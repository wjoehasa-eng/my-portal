/** 공부 스튜디오 Tailwind 빌드 설정 — 배포물에는 결과 CSS(../styles.css)만 들어갑니다. */
module.exports = {
  content: [require('path').join(__dirname, '..', 'index.html')],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Pretendard Variable"', 'Pretendard', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'Roboto', 'sans-serif']
      },
      colors: {
        toss: {
          bg: '#F2F4F6',
          card: '#FFFFFF',
          text: '#191F28',
          sub: '#4E5968',
          muted: '#8B95A1',
          blue: '#3182F6',
          blueDark: '#1B64DA',
          blueLight: '#E8F3FF',
          red: '#F04452',
          redLight: '#FFEBEE',
          green: '#00C471',
          greenLight: '#E6F9F0',
          border: '#E5E8EB'
        }
      },
      boxShadow: {
        toss: '0 2px 12px rgba(0, 0, 0, 0.04)',
        'toss-lg': '0 10px 28px rgba(0, 0, 0, 0.08)'
      }
    }
  },
  plugins: []
};
