# 2026-12-03 — Implement Streak và Heatmap

- Author: Codex
- Scope: Learning Progress API, Problem activity persistence, API Gateway route và kiểm thử.

## Spec và plan

- Spec: [LRN-011 Streak và Heatmap](../../../specs/02-learning/activity-streak/spec.md), Approved 1.0.
- Plan: [LRN-011 plan](../../../specs/02-learning/activity-streak/plan.md), được chủ sở hữu yêu cầu triển khai.
- Tasks: [LRN-011 tasks](../../../specs/02-learning/activity-streak/tasks.md).
- Spec status at start: Approved.

## Questions clarified

| Question              | Conclusion                                                                                       | Source                                      |
| --------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Streak tính theo gì?  | Ngày hoàn thành Problem đầu tiên và lần pass Quiz đầu tiên; activity lặp không thêm ngày streak. | Chủ sở hữu sản phẩm; LRN-011 FR-004/005     |
| Heatmap tính theo gì? | Mỗi accepted receipt và mỗi Quiz attempt FINISHED/pass là một activity.                          | Chủ sở hữu sản phẩm; LRN-011 FR-002/003/006 |
| Cửa sổ và timezone?   | Rolling 365 ngày đến hôm nay theo Asia/Ho_Chi_Minh, server tự tạo from/to.                       | Chủ sở hữu sản phẩm; LRN-011 FR-007/008     |
| Dữ liệu Problem cũ?   | Giữ receipt; backfill occurred_at từ received_at. Lịch sử cũ có thể thiếu hoặc lệch ngày.        | LRN-011 quyết định 3/4; migration LRN-006   |

## What was done

Learning hiện có `GET /api/progress/me/activity` dùng cho cả web và mobile. Route trả timezone,
from/to tự tính, current streak và 365 ngày heatmap, kể cả các ngày có count bằng 0. Trusted
principal hiện tại quyết định user được đọc; query không hỗ trợ bị ValidationPipe từ chối.

Progress ghi `occurred_at` cùng receipt event trong transaction hiện có. Migration LRN-011 backfill
các receipt cũ từ `received_at` và thêm index `(user_id, occurred_at)`. ActivityReader đọc các
projection Progress và Quiz trong database Learning. Gateway allowlist chính xác route mới.

Đặc tả, plan và checklist vẫn giữ riêng các giới hạn rollout: không thay contract Submission, không
đọc database Submission, không xoá receipt và không tích hợp client trong feature backend này.

## Why these choices

- Progress đã sở hữu receipt và là nơi chứa endpoint tiến độ cá nhân; Quiz attempt nằm trong cùng
  database Learning. Một read port của Progress tránh phụ thuộc vào repository ghi của Quiz.
- `occurred_at` lưu mốc nguồn để heatmap không phụ thuộc thời điểm consumer nhận message. Backfill
  từ `received_at` chỉ giữ tương thích với receipt cũ, không giả định phục hồi được lịch sử đầy đủ.
- Calculator domain dùng `Intl.DateTimeFormat` và phép cộng ngày UTC trên date key; không thêm thư
  viện hoặc bảng tổng hợp. PostgreSQL lọc timestamp theo ranh giới ngày Asia/Ho_Chi_Minh để tận dụng
  index receipt.
- Streak và heatmap dùng hai projection khác nhau: Problem/Quiz đã nhóm theo item để xác định lần
  hoàn thành đầu cho streak; receipt và attempt riêng lẻ để đếm heatmap.

## How the feature works

1. Web hoặc mobile gọi `GET /api/progress/me/activity`; Gateway xác thực token và chỉ forward route
   đã allowlist.
2. `MyProgressController` xác minh trusted principal bằng guard/decorator và gọi inbound
   `GetMyActivityUseCase`.
3. Use case chụp `now` một lần, calculator tạo from/to theo timezone cố định, rồi ActivityReader đọc
   theo principal user id: solved Progress, pass Quiz đầu tiên, receipt Problem trong khoảng và mọi
   Quiz attempt pass trong khoảng.
4. Calculator gom lần đầu theo Problem/Quiz để tính chuỗi ngày streak. Mỗi receipt/attempt pass trong
   cửa sổ tăng activityCount; mọi ngày trong cửa sổ được xuất ra kể cả ngày rỗng.
5. Mapper trả response DTO. Request đọc không thay đổi dữ liệu. Event `submission.accepted` mới ghi
   eventId và occurredAt qua use case hiện có; duplicate eventId không thêm receipt.
6. Lỗi lưu/đọc đi theo transaction, retry/DLQ và exception filter hiện có; không trả một phần
   heatmap. Request thiếu principal trả 401, query không hỗ trợ trả 400.

## Configuration

No configuration change.

## Verification

- `pnpm lint`: pass.
- `pnpm typecheck`: pass.
- `pnpm build`: pass cho cả sáu ứng dụng.
- Test tập trung Progress/Gateway: 8 suites pass, 135 tests pass; 3 PostgreSQL integration suites bị
  skip do thiếu cấu hình test database.
- `pnpm test`: không pass trong sandbox; 22 suite HTTP cần bind localhost bị lỗi `listen EPERM`,
  32 suite bị skip, còn 169 suite pass. Test suite của feature đã chạy riêng và pass.
- Not verified: chạy migration down/up và API/reader end-to-end trên PostgreSQL; RabbitMQ/PostgreSQL
  replay integration. Cần môi trường test cho phép database và local listener.

## Remaining

- Not done: client web/mobile, ngoài phạm vi LRN-011. Hoàn tất kiểm tra migration/API integration
  khi có PostgreSQL test riêng và chạy full HTTP suite trong môi trường cho phép bind localhost.
- Risks: receipt Problem đã tồn tại được backfill từ `received_at`; streak có thể thiếu hoạt động cũ
  và heatmap lịch sử có thể xếp một số event vào ngày gần đúng. Receipt vẫn cần được giữ để bảo toàn
  idempotency.
