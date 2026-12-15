# FrameCut — 영상에서 원하는 프레임을 골라 저장하고 구간을 자르는 데스크톱 앱

> A local Electron desktop app for stepping through video frame by frame, saving stills at source resolution, and trimming segments (stream copy or re-encode). React 19 + TypeScript on top of the system ffmpeg.

**한 줄로**: 영상 제작 중 필요한 장면을 이미지로 뽑고 구간을 잘라내는 일을, 업로드 없이 내 PC 안에서 키보드로 처리하는 도구.

## 무엇을 만들었나

- **프레임 단위 이동**: ← / → 1프레임, Shift 10프레임, 타임라인 휠, `#120` 같은 프레임 번호나 타임코드로 점프
- **이미지 저장**: 현재 프레임 저장(PNG · JPG · WebP), 클립보드 복사, 북마크한 프레임 일괄 추출, 구간 안에서 초·프레임 간격으로 등간격 추출
- **주변 7프레임 비교 바**: 눈 감은 컷을 피해 옆 프레임을 바로 골라 저장
- **구간 자르기**: 무손실(stream copy)과 정확(재인코딩, H.264 CRF 17) 두 모드, 여러 구간 병합, 음성 포함 여부 선택
- **미리보기 프록시**: 앱 화면에서 재생되지 않는 코덱은 미리보기용 영상을 따로 만들어 재생

## 왜 이렇게 만들었나

- **자르기 모드를 둘로 나눴다.** stream copy는 빠르고 화질 손실이 없지만 키프레임에서만 시작할 수 있고, 재인코딩은 느리지만 지정한 지점에서 자른다.
- **2단계 탐색**: 목표 1.5초 앞까지 빠르게 건너뛴 뒤 거기서부터 디코딩해, 긴 영상에서도 처음부터 읽지 않는다.
- **렌더러를 격리했다**: `contextIsolation` 켬, `nodeIntegration` 끔. 파일과 ffmpeg 접근은 preload로 노출한 IPC로만 한다.

## 어떻게 검증했나

- `npm run typecheck` 통과 (2026-12-15)
- 240프레임 합성 영상(29.97fps)으로 자르기 두 모드의 병합 출력을 실행해 확인. 요청 3.5초에 정확 모드는 3.53초, 무손실 모드는 키프레임에 맞춰져 6.24초
- **자동화 테스트는 없다**

## 알려진 문제

- 같은 합성 영상에서 이미지 추출 결과를 원본과 대조했더니, 표본 35장이 모두 **요청한 프레임보다 1장 뒤**의 프레임이었고 마지막 프레임은 저장되지 않았다. 탐색 시각에 더하는 0.5ms 보정값(`electron/ffmpegService.ts`의 `buildHybridSeekArgs`)이 원인으로 보이며 아직 수정 전이다.

## 기술 스택

Electron 34 · React 19 · TypeScript 5.7 · Vite 6 · Tailwind CSS 4 · esbuild · ffmpeg / ffprobe(시스템 설치본)

## 실행 방법

`ffmpeg`와 `ffprobe`가 PATH에 있어야 한다.

```bash
npm install
npm run build
npm start
```

Windows에서는 `start.bat`을 실행하면 설치와 빌드까지 한 번에 된다.

## 상태

개인 작업용으로 쓰는 v1.0. 설치 파일 배포는 없다.
