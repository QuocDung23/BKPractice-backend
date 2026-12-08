# 2026-12-07 – Đồng bộ ngưỡng đánh giá Recommendation

- Tác giả Codex
- Phạm vi lệnh đánh giá Recommendation và hướng dẫn cài encoder
- [Spec](../../../specs/02-learning/recommendation/spec.md) · [Plan](../../../specs/02-learning/recommendation/plan.md) · [Tasks](../../../specs/02-learning/recommendation/tasks.md)

Lệnh `recommendation:evaluate` dùng `--env-file-if-exists=.env` như lệnh tạo embedding. Node nạp cấu hình của backend và ưu tiên biến đã export trong shell. Evaluator ghi ngưỡng thực tế trong kết quả, giúp đối chiếu với runtime. Hướng dẫn batch nêu yêu cầu Python 3.11 trở lên.

Xác minh ngoài database bằng vector tổng hợp. Lệnh evaluator trả `0.99` từ file `.env` thử nghiệm và trả `0.87` khi biến trong shell ghi đè. Prettier và kiểm tra whitespace đạt. Phép thử xác minh cấu hình của CLI.
