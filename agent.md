# Agent Guidelines

## Git Workflow
- **Luôn luôn commit sau mỗi lần sửa đổi:** Ngay sau khi hoàn tất bất kỳ chỉnh sửa mã nguồn, cấu hình hoặc tài liệu nào trong repository này, phải tạo `git commit` ngay (không chờ người dùng nhắc lại) với commit message rõ ràng theo quy ước conventional commits (`fix(...)`, `feat(...)`, `docs(...)`, ...).
- Nếu chưa cấu hình `user.name`/`user.email` trong môi trường chạy lệnh, lấy author từ commit gần nhất và truyền tạm qua `git -c user.name="..." -c user.email="..." commit`.
- Lưu ý: Không tự động `git push` nếu chưa được yêu cầu (hoặc khi môi trường sandbox chặn Git Credential Manager).
