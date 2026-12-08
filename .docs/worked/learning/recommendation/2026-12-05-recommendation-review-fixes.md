# 2026-12-05 – Sửa các phát hiện khi review Recommendation

- Tác giả Codex
- Phạm vi Learning, CI PostgreSQL và bộ đánh giá ngoại tuyến
- [Spec LRN-007 v1.1 đã duyệt](../../../specs/02-learning/recommendation/spec.md) · [Plan](../../../specs/02-learning/recommendation/plan.md) · [Tasks](../../../specs/02-learning/recommendation/tasks.md)

## Quyết định triển khai

Giữ quy trình chạy migration riêng theo [OPS-001](../../../specs/00-system/continuous-deployment/spec.md). Adapter kiểm tra bảng embedding trong snapshot đọc trước khi truy vấn vector. Khi bảng chưa có, use case lấy kết quả từ Course và Topic/Tag. Khi bảng sẵn sàng và đã nạp embedding, nhánh semantic hoạt động với thứ tự và hợp đồng hiện tại.

Workflow đưa suite Recommendation vào bước đã có PostgreSQL và `TEST_DATABASE_URL`. Bộ đánh giá giữ các nhãn liên quan khác Topic và thêm bài liên quan cùng Topic cho mỗi tập. Ngoài precision tổng thể, báo cáo ghi bài liên quan của baseline bị đẩy khỏi top 3, để nhận ra trường hợp nhánh semantic làm một ca cụ thể kém đi.

## Cấu hình

Giữ cấu hình môi trường hiện hành. Các bước chuẩn bị dữ liệu và cách đọc chỉ số nằm trong [hướng dẫn demo](../../../../tools/recommendation/README.md).

## Xác minh

- Typecheck, ESLint và build Learning Service đạt. Test Recommendation và Gateway đạt 123 ca, gồm test trả Course và Topic/Tag khi bảng embedding chưa có.
- Xác minh đáp án của bốn test case mới bằng cách giải trực tiếp. Chạy thử evaluator với vector tổng hợp và xác nhận mỗi tập có baseline khác 0, đồng thời phát hiện một bài liên quan bị đẩy khỏi top 3.
- Suite PostgreSQL được nối vào CI. Lượt chạy local bỏ qua suite vì thiếu database test. Kết quả xếp hạng với E5 thật còn chờ đánh giá.
