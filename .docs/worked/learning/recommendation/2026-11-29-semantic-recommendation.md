# 2026-11-29 — Recommendation với E5 và exact KNN

- Author: Codex
- Scope: Learning, cache HTTP phía Gateway và công cụ chuẩn bị demo
- [Spec LRN-007](../../../specs/02-learning/recommendation/spec.md) · [Plan](../../../specs/02-learning/recommendation/plan.md) · [Tasks](../../../specs/02-learning/recommendation/tasks.md)
- Spec trước thay đổi: Approved 1.0. Người dùng chọn multilingual E5 Small và yêu cầu triển khai flow v1.1.

## Quyết định

| Câu hỏi           | Kết luận                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------ |
| Model và cách tìm | E5 Small với revision cố định, vector 384 chiều và exact cosine chạy trong domain Learning |
| Thứ tự và căn cứ  | Course trước, tối đa ba semantic từ tối đa năm bài nền, rồi Topic/Tag đến tổng 10          |
| Cập nhật nội dung | Kiểm tra fingerprint khi đọc. Batch khóa Problem khi ghi để tránh job cũ ghi đè bản mới    |
| Ngưỡng chạy thử   | `0.75` là mặc định tạm, hiệu chỉnh bằng lệnh đánh giá trước khi kết luận chất lượng        |

## Thay đổi và luồng

Migration tạo `problem_embeddings` trong PostgreSQL Learning. Batch mã hóa bốn trường đề bài công khai bằng Python và lưu vector chuẩn hóa theo model key và fingerprint. CLI đánh giá dùng cùng ranker TypeScript từ module Recommendation với dữ liệu seed và bộ đề demo đã gắn nhãn.

Gateway giữ principal tin cậy và đặt `Cache-Control: private, no-store` trên route. Controller Learning kiểm tra đầu vào, gọi use case và trả `{ items }`. Adapter đọc Course, tiến độ, vector và Topic/Tag từ một snapshot chỉ đọc. Use case xếp hạng, loại trùng và trả lý do công khai. Bài chưa có vector phù hợp vẫn có thể xuất hiện theo Course hoặc Topic/Tag.

## Cấu hình

`RECOMMENDATION_MIN_COSINE` đặt ngưỡng cosine cho Learning và CLI đánh giá. `RECOMMENDATION_PYTHON` đặt Python dùng bởi batch. Xem lệnh, cách chuẩn bị model và dữ liệu trong [README Recommendation](../../../../tools/recommendation/README.md).

## Kiểm chứng

- TypeScript và ESLint đạt. Build Learning Service và API Gateway đạt.
- Jest theo phạm vi Recommendation và Gateway đạt 122 test, bỏ qua một integration PostgreSQL khi thiếu `TEST_DATABASE_URL`.
- Kiểm tra cú pháp Python, 11 bài fixture, 10 tình huống có nhãn và hai test case của lời giải BFS mẫu. Smoke test encoder với model tạm xác minh vector 384 chiều, cắt token và chuẩn hóa.
- Lượt chạy toàn bộ Jest gặp hạn chế bind socket và subprocess trong môi trường hiện tại.
- Lượt đánh giá E5 thật dừng ở bước tải model. Shell không truy cập Hugging Face và cache thiếu revision đã chọn. Còn cần chạy migration và integration PostgreSQL, đánh giá held-out bằng weights thật và chạy demo xuyên các service.
