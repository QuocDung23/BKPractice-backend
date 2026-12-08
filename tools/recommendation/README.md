# Demo Recommendation với multilingual E5 Small

CLI và Learning cùng chọn `intfloat/multilingual-e5-small` tại revision `fd1525a9fd15316a2d503bf26ab031a61d056e98`. Encoder tạo vector chuẩn hóa 384 chiều từ tiêu đề, đề, input và output. Script lưu trữ vector dùng fingerprint SHA-256 của chính các trường này. Learning kiểm tra lại fingerprint khi đọc. [Snapshot model](https://huggingface.co/intfloat/multilingual-e5-small/tree/fd1525a9fd15316a2d503bf26ab031a61d056e98)

## Đánh giá ngoại tuyến

Chạy từ root backend. Dùng Python 3.11 trở lên trên máy chạy batch. Có thể dùng cache Hugging Face có sẵn và `HF_HUB_OFFLINE=1` khi máy chạy batch không có mạng. Lệnh đánh giá đọc cấu hình từ `.env` và ưu tiên biến đã export trong shell, giống lệnh tạo embedding.

```sh
python3 -m venv /tmp/bkpractice-recommendation-venv
/tmp/bkpractice-recommendation-venv/bin/python -m pip install -r tools/recommendation/requirements.txt
export RECOMMENDATION_PYTHON=/tmp/bkpractice-recommendation-venv/bin/python
pnpm recommendation:evaluate calibration
pnpm recommendation:evaluate heldOut
```

Ngưỡng mặc định `0.75` là điểm bắt đầu chưa được hiệu chỉnh. Dùng `RECOMMENDATION_MIN_COSINE` để thử ngưỡng trên calibration, rồi dùng đúng ngưỡng đã chọn cho lượt heldOut và môi trường Learning. Compose đọc biến này từ cấu hình hiện tại. Script so sánh ba vị trí sau Course trên 250 bài seed và bộ đề demo. Số liệu tính theo nhãn đã ghi trong fixture. Bài xuất hiện ngoài tập nhãn cần được người biên soạn chấm trước khi kết luận chất lượng. Đối với ca `recommendation-maze`, kiểm tra `recommendation-word-ladder` có trong top 3 semantic. Bài lưới có phí là ca nhiễu cùng Topic và giống cách diễn đạt.

`semanticOutsideTaxonomy` đếm ca tìm được bài liên quan khác Topic. Hai ca tổng đoạn và cặp giá trị còn có bài liên quan cùng Topic. `displacedBaselineRelevantAt3` đếm các lượt một bài liên quan có trong top 3 Topic/Tag bị đẩy khỏi top 3 sau khi thêm semantic. Từng ca ghi rõ slug trong `displacedBaselineRelevant`.

## Chuẩn bị môi trường demo

Chạy migration riêng theo quy trình deploy hiện tại. Nếu API lên trước migration, endpoint vẫn trả gợi ý Course và Topic/Tag. Chạy migration và batch để có gợi ý semantic. Dùng database Learning của môi trường demo. Nếu danh mục seed đã nạp thì bắt đầu từ lệnh seed Recommendation.

```sh
pnpm migration:run:learning
pnpm seed:demo:learning
pnpm seed:demo:recommendations
pnpm recommendation:embeddings
pnpm recommendation:embeddings --check-only
```

CLI `--check-only` trả mã lỗi khi vẫn còn bài công bố thiếu vector hợp lệ hoặc danh mục rỗng. Khi sửa đề, chạy batch lại trước demo. Chạy web sau khi API đã phản hồi qua Gateway.

1. Dùng tài khoản mới hoặc chưa từng giải bài Thoát mê cung ít bước nhất. Bài nằm trong học phần Luyện tập thuật toán.
2. Nộp lời giải BFS để nhận Accepted. Khi Learning ghi tiến độ, mở `/practice`. Bài Course dự kiến là Tổng thời gian luyện tập. Thứ hạng semantic dùng vector thật.
3. Xác nhận lý do của bài Biến đổi từ ít bước nhất nếu xuất hiện. Bài nền trong lý do phải là Thoát mê cung ít bước nhất. Dùng tài khoản khác nếu cần trình diễn lại lần Accepted đầu tiên.

Mẫu nộp cho bài Thoát mê cung ít bước nhất.

```python
from collections import deque

rows, cols = map(int, input().split())
grid = [input().strip() for _ in range(rows)]
start = next((r, c) for r in range(rows) for c in range(cols) if grid[r][c] == "S")
queue = deque([(start[0], start[1], 0)])
visited = {start}
answer = -1
while queue:
    r, c, distance = queue.popleft()
    if grid[r][c] == "T":
        answer = distance
        break
    for dr, dc in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        nr, nc = r + dr, c + dc
        if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] != "#" and (nr, nc) not in visited:
            visited.add((nr, nc))
            queue.append((nr, nc, distance + 1))
print(answer)
```
