# 2026-12-03 — Spec và kế hoạch Streak/Heatmap

- Author: Codex
- Scope: Learning Progress; spec, plan và task checklist; không triển khai code.

## Spec và plan

- Spec: [LRN-011 Streak và Heatmap hoạt động học](../../../specs/02-learning/activity-streak/spec.md), Approved 1.0.
- Plan: [LRN-011 plan](../../../specs/02-learning/activity-streak/plan.md), Draft for review.
- Tasks: [LRN-011 tasks](../../../specs/02-learning/activity-streak/tasks.md), Draft; tất cả task chưa bắt đầu.
- Spec status at start: Chưa có spec riêng cho streak; LRN-006 Progress đang Approved và loại streak khỏi phạm vi.

## Questions clarified

| Question | Conclusion | Source |
| -------- | ---------- | ------ |
| Hành động nào được tính? | Theo yêu cầu: streak chỉ tính lần đầu ACCEPTED của mỗi Problem và lần pass đầu của mỗi Quiz; heatmap tính từng submission thành công và từng Quiz attempt pass. | Yêu cầu người dùng; LRN-006 và LRN-009 |
| Hai client đang dùng chung timezone nào? | Không có timezone chung: web dùng timezone browser, mobile dùng timezone thiết bị. Chốt dùng Asia/Ho_Chi_Minh cố định cho API để kết quả thống nhất. | Frontend progress/utils.ts; mobile home-view.tsx; môi trường phiên Asia/Ho_Chi_Minh |
| Heatmap dùng cửa sổ nào? | Người dùng chốt cửa sổ rolling 365 ngày; API tự tính from/to và trả đủ 365 ngày đến hôm nay. | Yêu cầu người dùng ngày 2026-12-03 |
| Streak hiện tại còn sống tới khi nào? | Nếu hôm nay chưa hoạt động thì đếm từ hôm qua; chỉ trả 0 nếu không hoạt động hôm nay hoặc hôm qua. | Frontend progress/utils.ts |
| Dữ liệu Problem cũ có đầy đủ không? | Không. Dùng receipt hiện có với độ chính xác gần đúng; không đọc DB Submission để backfill; event mới lưu occurredAt. | ProgressEventReceipt entity; migration Lrn006Progress |

## What was done

Hoàn thiện spec Approved LRN-011 phiên bản 1.0 với cửa sổ rolling 365 ngày, tạo plan kiến trúc và
task checklist implementation ở trạng thái Draft for review. Thêm feature vào chỉ mục spec và PM
plan. Quy tắc streak/heatmap giữ nguyên như người dùng chốt; LRN-006 và LRN-009 không bị sửa.

Chưa thay đổi source code.

## Why these choices

- Learning đã sở hữu Progress, Problem và Quiz; hai client có thể đọc một nguồn qua Gateway mà không
  thêm service hoặc đọc database của Submission.
- Heatmap cần từng sự kiện Problem; eventId hiện đã được dùng để chống trùng, nhưng occurredAt cần
  được lưu cho các event mới để xếp ngày đúng.
- Cửa sổ rolling 365 ngày dùng chung cho hai client; dữ liệu receipt vẫn được giữ lâu hơn để bảo toàn
  idempotency.
- Timezone cố định Asia/Ho_Chi_Minh là đề xuất cần duyệt, vì timezone thiết bị hiện tại không đảm
  bảo đồng bộ giữa các client.

## How the feature works

1. Web hoặc mobile gọi GET /api/progress/me/activity qua Gateway, không gửi khoảng ngày.
2. Gateway xác thực access token và chuyển principal tin cậy đến Learning.
3. Learning đọc các Problem submission ACCEPTED và Quiz attempt FINISHED/pass thuộc user hiện tại.
4. Learning tạo cửa sổ 365 ngày theo Asia/Ho_Chi_Minh, tính streak từ lần hoàn thành đầu của mỗi
   item và tính heatmap theo mọi event thành công.
5. API trả currentStreakDays, from/to tự tính và 365 daily buckets, gồm cả ngày không hoạt động.
6. Request có query không hỗ trợ trả 400; request không xác thực trả 401. GET không đổi state.

Đây là flow được mô tả trong spec, chưa được triển khai.

## Configuration

No configuration change.

## Verification

- Commands run and their results: Đã rà soát spec LRN-006/LRN-009, kiến trúc Learning, controller/
  repository Progress, quiz attempt persistence, Gateway route tests và source web/mobile.
- Not verified: Không chạy tests/build; chưa triển khai source code; plan còn Draft for review.

## Remaining

- Not done: Chưa triển khai API hoặc client integration; task checklist chưa thực hiện.
- Risks: Heatmap Problem trước rollout không đầy đủ và mốc nhận message có thể khác thời điểm
  occurredAt. Receipt vẫn phải được giữ để LRN-006 xử lý duplicate/replay an toàn.
