// 示例: React 组件中的待翻译字符串
// 扫描后将生成对应的 i18n key

export function LoginForm() {
  return (
    <div className="login-form">
      <h1>用户登录</h1>
      <p>请输入您的账号和密码</p>
      
      <form>
        <label>用户名</label>
        <input type="text" placeholder="请输入用户名" />
        
        <label>密码</label>
        <input type="password" placeholder="请输入密码" />
        
        <button type="submit">登录</button>
        <button type="button">忘记密码？</button>
      </form>
      
      <div className="footer">
        <span>还没有账号？</span>
        <a href="/register">立即注册</a>
      </div>
    </div>
  );
}

// 扫描结果示例:
// - "用户登录" → login.title
// - "请输入您的账号和密码" → login.subtitle
// - "用户名" → login.username_label
// - ...
