# K8s 中间件连接信息

## 公共中间件地址

所有项目共享以下中间件，通过命名隔离实现资源分离。

### MySQL
- **地址**: `192.168.50.154`
- **端口**: `30306`
- **Root 用户名**: `root`
- **Root 密码**: `DAZezFX6kw3VWaCCR0kvR03fuBTV/wGj`
- **普通用户名**: `devuser`
- **普通用户密码**: `kyeO0JYhhO3R4XLeQg6APRgXTi/XAimp`
- **数据库**: `devdb`

### Redis
- **地址**: `192.168.50.154`
- **端口**: `30379`
- **密码**: `HL+4E5JXv2zGQ1TivobhKcNvXtdSB189`

### MongoDB
- **地址**: `192.168.50.154`
- **端口**: `30017`
- **用户名**: `admin`
- **密码**: `J63ST9rbn5mDVPEjR4mmaRhfJHkeZhfC`

### MinIO
- **外部域名 API**: `http://minio.api.inspirai.store:19000`
- **API 地址**: `192.168.50.154`
- **API 端口**: `30900`
- **控制台地址**: `192.168.50.154`
- **控制台端口**: `30901`
- **用户名**: `minioadmin`
- **密码**: `c4vap2id5+D3iacpxXa5/2nBDK9rmVC6`
- **HTTPS 控制台**: `https://minio-console.inner.inspirai.store`
- **LoadBalancer**: `http://192.168.50.154:9000` 或 `http://192.168.50.20:9000`

---

## Magic Book 项目专用配置

### 命名隔离规范

| 资源类型 | Test 环境 | UAT 环境 |
|---------|----------|----------|
| MySQL 数据库 | `magicbook_test` | `magicbook_uat` |
| MySQL 用户 | `magicbook_test` | `magicbook_uat` |
| Redis DB | `1` | `2` |
| MinIO Bucket | `book-test` | `book` |

### 域名规划

| 服务 | Test 环境 | UAT 环境（外网可访问） |
|-----|----------|----------------------|
| 用户前端 | `book.inner.inspirai.store` | `book.uat.inspirai.store` |
| 管理后台 | `book-admin.inner.inspirai.store` | `book-admin.uat.inspirai.store` |
| API 后端 | `book-api.inner.inspirai.store` | `book-api.uat.inspirai.store` |

### MySQL 连接信息

**Test 环境:**
```
Host: 192.168.50.154
Port: 30306
User: magicbook_test
Password: MagicBook_Test_2024!
Database: magicbook_test
DSN: magicbook_test:MagicBook_Test_2024!@tcp(192.168.50.154:30306)/magicbook_test
```

**UAT 环境:**
```
Host: 192.168.50.154
Port: 30306
User: magicbook_uat
Password: MagicBook_UAT_2024!
Database: magicbook_uat
DSN: magicbook_uat:MagicBook_UAT_2024!@tcp(192.168.50.154:30306)/magicbook_uat
```

### MinIO Bucket 信息

| Bucket | 用途 | 公开读 |
|--------|------|-------|
| `book-test` | Test 环境图片/音频存储 | ✅ 是 |
| `book` | UAT 环境图片/音频存储 | ✅ 是 |

**公开访问 URL 格式:**
- Test: `http://192.168.50.154:30900/book-test/{object-key}`
- UAT: `http://192.168.50.154:30900/book/{object-key}`

---

## 初始化脚本

### MySQL 数据库初始化

```sql
-- 连接命令
-- mysql -h192.168.50.154 -P30306 -uroot -p'DAZezFX6kw3VWaCCR0kvR03fuBTV/wGj'

-- Test 环境
CREATE DATABASE IF NOT EXISTS magicbook_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'magicbook_test'@'%' IDENTIFIED BY 'MagicBook_Test_2024!';
GRANT ALL PRIVILEGES ON magicbook_test.* TO 'magicbook_test'@'%';

-- UAT 环境
CREATE DATABASE IF NOT EXISTS magicbook_uat CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'magicbook_uat'@'%' IDENTIFIED BY 'MagicBook_UAT_2024!';
GRANT ALL PRIVILEGES ON magicbook_uat.* TO 'magicbook_uat'@'%';

FLUSH PRIVILEGES;
```

### MinIO Bucket 初始化

```bash
# 配置 mc 客户端
mc alias set k8sminio http://192.168.50.154:30900 minioadmin 'c4vap2id5+D3iacpxXa5/2nBDK9rmVC6'

# 创建 bucket
mc mb k8sminio/book-test
mc mb k8sminio/book

# 设置公开读策略（仅允许下载，不允许列表）
mc anonymous set download k8sminio/book-test
mc anonymous set download k8sminio/book

# 验证
mc ls k8sminio/
mc anonymous get k8sminio/book-test
mc anonymous get k8sminio/book
```
