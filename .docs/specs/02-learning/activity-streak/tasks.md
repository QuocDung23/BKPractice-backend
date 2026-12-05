# LRN-011 — Công việc triển khai Streak và Heatmap

Đặc tả liên quan: ./spec.md  
Kế hoạch liên quan: ./plan.md

Trạng thái: In progress theo LRN-011 spec 1.0 và plan đã được chủ sở hữu sản phẩm chấp thuận để
triển khai. Bước làm rõ hoàn tất; các task được cập nhật sau khi thực hiện và xác minh.

## Chuẩn bị

- [x] **LRN-011-T001 — Nền tảng.** Đọc spec/plan/kiến trúc Learning/ADR 0002; xác nhận Progress sở hữu
      receipt và Quiz attempt ở cùng database Learning (FR-001, SR-003).
- [x] **LRN-011-T002 — Ranh giới.** Kiểm tra trạng thái Git, route Gateway, accepted event payload và
      migration receipt; không đổi contract Submission (FR-002, SR-003).
- [x] **LRN-011-T003 — Kế hoạch được duyệt.** Xác nhận chủ sở hữu yêu cầu implementation và không còn câu hỏi chặn trước
      implementation.

## Domain

- [x] **LRN-011-T004 — Activity projection.** Thêm kiểu dữ liệu tối thiểu cho timestamp nguồn và ngày
      activity; không tạo aggregate/table cho từng loại event (FR-004–FR-007).
- [x] **LRN-011-T005 — Calendar calculator.** Tính rolling 365 ngày, activityCount, first completion
      theo user+Problem/user+Quiz và current streak theo Asia/Ho_Chi_Minh (FR-004–FR-008, FR-010).
- [x] **LRN-011-T006 — Unit domain.** Kiểm tra event lặp, item lặp, nhiều activity một ngày, zero-day,
      streak hôm nay/hôm qua, ngày đầu cửa sổ và nửa đêm (AC-003–AC-008).

## Application

- [x] **LRN-011-T007 — Out port.** Khai báo ActivityReader cho first completion và activity event trong
      cửa sổ, lọc theo user (FR-001–FR-010, SR-001–SR-003).
- [x] **LRN-011-T008 — In port.** Thêm GetMyActivity inbound port và token trong folder Progress
      (FR-009).
- [x] **LRN-011-T009 — Use case.** Lấy principal hiện tại, chụp một mốc now, yêu cầu dữ liệu projection,
      gọi calculator và trả kết quả hoàn chỉnh (FR-005–FR-010).
- [x] **LRN-011-T010 — Unit application.** Kiểm tra không nhận userId từ client, không gọi reader khi
      principal thiếu, lỗi reader không trả response một phần (SR-001/002; AC-009–AC-012).

## Persistence và messaging

- [x] **LRN-011-T011 — Entity receipt.** Thêm occurredAt cho ProgressEventReceipt, giữ eventId/userId/
      problemId/receivedAt và khóa idempotency hiện có (FR-002, FR-012).
- [x] **LRN-011-T012 — Migration.** Thêm cột occurred_at, backfill từ received_at, tạo index theo
      user_id/occurred_at; không sửa migration lịch sử (FR-012).
- [ ] **LRN-011-T013 — Migration test.** Chạy down/up trên PostgreSQL test; xác nhận receipt/eventId
      còn nguyên, backfill và index đúng, rollback không mất state. Test đã thêm nhưng bị skip do môi
      trường chưa có TEST_DATABASE_URL.
- [x] **LRN-011-T014 — Consumer/repository.** Ghi event.occurredAt cùng receipt và Progress trong
      transaction; duplicate eventId không tăng activity (FR-002, FR-012).
- [x] **LRN-011-T015 — ActivityReader adapter.** Đọc Problem receipt, Progress first solve và Quiz
      FINISHED/pass từ database Learning; lọc event theo rolling 365 ngày (FR-002–FR-010, SR-003).
- [x] **LRN-011-T016 — Adapter tests.** Kiểm tra SQL/projection, user isolation, khoảng ngày, Quiz pass
      đầu và từng attempt pass (AC-002–AC-005).
- [ ] **LRN-011-T017 — Messaging regression.** Kiểm accepted, duplicate, rollback/retry và replay giữ
      occurredAt/idempotency; không đổi queue hoặc contract (AC-002; LRN-006-FR-004/010). Consumer
      unit đã qua; test PostgreSQL/RabbitMQ bị skip do không có cấu hình test riêng.

## Presentation và Gateway

- [x] **LRN-011-T018 — DTO.** Thêm response DTO cho from, to, timeZone, currentStreakDays và days
      gồm đúng 365 items (FR-008/009).
- [x] **LRN-011-T019 — Controller.** Thêm GET /api/progress/me/activity vào MyProgressController,
      dùng principal guard, filter, empty query DTO và inbound port (FR-009, SR-001/002).
- [x] **LRN-011-T020 — Module wiring/barrels.** Đăng ký port, use case, reader và controller theo
      convention module Progress.
- [ ] **LRN-011-T021 — Swagger/API tests.** Kiểm tra response, 401, query không hỗ trợ trả 400,
      current user isolation, 365 ngày và ngày rỗng (AC-001, AC-006–AC-012). Controller/query unit
      đã qua; kiểm thử HTTP thật bị skip do thiếu TEST_DATABASE_URL.
- [x] **LRN-011-T022 — Gateway route.** Thêm chính xác GET route vào learningRoutes và kiểm thử forward;
      path gần giống hoặc không được phép phải bị chặn (FR-001, AC-001).

## Kiểm thử và bàn giao

- [x] **LRN-011-T023 — Regression.** Chạy test Progress/Quiz/Gateway liên quan; kiểm các route cũ
      không thay đổi.
- [ ] **LRN-011-T024 — Quality gates.** Chạy pnpm lint, pnpm typecheck, pnpm test và pnpm build; ghi
      kết quả thật và baseline. Lint/typecheck/build pass; `pnpm test` bị sandbox chặn localhost, xem
      Worked.
- [x] **LRN-011-T025 — CodeGraph.** N/A — repository không có `.codegraph/`, theo AGENTS.md không
      khởi tạo index.
- [x] **LRN-011-T026 — Đối chiếu spec.** Kiểm từng FR/SR/AC và xác nhận custom range, purge receipt,
      longest streak, failed activity và client integration chưa bị thêm.
- [x] **LRN-011-T027 — Worked entry.** Ghi flow thực tế, migration, câu hỏi đã chốt, verification và
      giới hạn lịch sử Problem.
