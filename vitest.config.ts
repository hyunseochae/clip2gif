// 순수 함수 단위 테스트 전용 설정 (앱 빌드용 플러그인을 불러오지 않는다)
export default {
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
}
