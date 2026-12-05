# Learning Progress — Streak và Heatmap

Nguồn: [LRN-011 spec](../../../../specs/02-learning/activity-streak/spec.md),
[architecture plan](../../../../specs/02-learning/activity-streak/plan.md) và
[task checklist](../../../../specs/02-learning/activity-streak/tasks.md).

Trạng thái: code đã triển khai; lint, typecheck, build và các test unit liên quan đều qua. PostgreSQL
integration và toàn bộ suite còn cần xác minh trong môi trường cho phép kết nối database và bind
localhost.

## Scope đã chốt

- Streak nhận ngày hoàn thành đầu tiên của mỗi Problem và lần pass đầu tiên của mỗi Quiz.
- Heatmap đếm mọi submission Problem ACCEPTED và mọi Quiz attempt pass.
- Cửa sổ heatmap luôn có 365 ngày lịch gần nhất, từ hôm nay trừ 364 ngày đến hôm nay, theo
  Asia/Ho_Chi_Minh.
- 365 ngày là phạm vi heatmap; không purge receipt vì receipt còn bảo vệ idempotency của LRN-006.
- Lịch sử Problem cũ không đầy đủ; event mới phải lưu occurredAt từ submission.accepted.

## API

GET /api/progress/me/activity không nhận query/body và chỉ trả dữ liệu của principal hiện tại.
Web và mobile gọi cùng route qua Gateway.

Response gồm:

- from/to: 365 ngày lịch tính theo timezone tính năng.
- timeZone: Asia/Ho_Chi_Minh.
- currentStreakDays: streak hiện tại, giữ được nếu hôm qua hoạt động và hôm nay chưa.
- days: đúng 365 phần tử theo thứ tự ngày, mỗi phần tử có activityCount; ngày rỗng trả 0.

## Các lát cắt triển khai

1. **Schema và nguồn activity:** thêm occurred_at vào receipt, backfill receipt hiện có từ received_at,
   tạo index và cập nhật consumer để event mới ghi thời điểm gốc trong transaction.
2. **Read model và phép tính:** thêm ActivityReader trong Progress để đọc first completion và event
   Problem/Quiz. Calculator thuần domain tạo cửa sổ 365 ngày, heatmap và streak.
3. **REST:** thêm inbound use case, DTO, route trong MyProgressController, guard/filter và wiring.
4. **Gateway:** allowlist chính xác route activity và test forwarding.
5. **Bàn giao:** chạy test cách ly, migration test, quality gates, đối chiếu FR/AC và cập nhật worked.

## Migration và rollout

- Dừng toàn bộ consumer Learning cũ, chạy migration, sau đó khởi động phiên bản mới. Consumer cũ
  không ghi occurred_at và sẽ lỗi sau migration; không rollout xen kẽ hai phiên bản.
- Migration giữ nguyên eventId, backfill received_at và không xoá receipt.
- Receipt nền từ migration LRN-006 chỉ đại diện last_event_id của mỗi Problem và có mốc updated_at;
  heatmap cũ vì vậy không đảm bảo đủ mọi lần nộp hoặc đúng ngày.
- Sau khi Learning và Gateway đã triển khai, web/mobile có thể chuyển sang route chung. Client
  integration không thuộc LRN-011.
- Không có biến môi trường, queue mới, backfill từ database Submission hay retention job.

## Kiểm chứng

- 8 suite tập trung Progress/Gateway pass, 135 test pass; 3 suite PostgreSQL bị skip do không có
  cấu hình test database.
- `pnpm lint`, `pnpm typecheck` và `pnpm build` pass.
- `pnpm test` toàn repo chưa pass trong sandbox: 22 suite HTTP không bind được localhost (`EPERM`),
  32 suite bị skip và 169 suite pass.
- CodeGraph không chạy vì repository không có `.codegraph/`.

## Rủi ro

- Lịch sử Problem trước rollout chỉ có receipt một phần và thời điểm received_at, không thể dựng lại
  chính xác từ Learning. API không được quảng bá lịch sử này là đầy đủ.
- Mọi sửa đổi receipt phải nằm trong transaction hiện tại để không phá idempotency khi replay.
- Timezone phải được dùng nhất quán trong phép tính server-side; không để browser/device đổi ngày.
