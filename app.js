const { createApp, ref, reactive, computed, onMounted, watch } = Vue;
const { createRouter, createWebHashHistory, useRouter, useRoute } = VueRouter;

// ===================== API 配置 =====================
// const API_BASE = '/api'; // 修改为你的后端地址
const API_BASE = 'https://47vdwg977360.vicp.fun/backend-service/admin-api'; // dev
// const API_BASE = 'https://499323j1m5.vicp.fun/server-api/admin-api'; // prod

// 通用请求封装：超时 + 自动重试一次
async function fetchWithRetry(url, options = {}, retries = 1, timeout = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  } catch (err) {
    clearTimeout(timer);
    if (retries > 0) {
      // 等待 500ms 后重试
      await new Promise(r => setTimeout(r, 500));
      return fetchWithRetry(url, options, retries - 1, timeout);
    }
    throw new Error('网络请求失败，请检查网络后重试');
  }
}

async function apiRequest(url, params = {}) {
  const query = new URLSearchParams(params).toString();
  const fullUrl = query ? `${API_BASE}${url}?${query}` : `${API_BASE}${url}`;
  return fetchWithRetry(fullUrl);
}

async function apiPost(url, data = {}) {
  return fetchWithRetry(`${API_BASE}${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
}

function formatTimestamp(timestamp) {
  if(!timestamp) return ''  
  const date = new Date(timestamp);
  const y = date.getFullYear()
  const m = date.getMonth() + 1
  const d = date.getDate()
  return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0')
}

// ===================== 模拟数据（后端未就绪时使用）=====================
const MOCK_MODE = false; // 后端就绪后改为 false

function mockSalaryData(month) {
  return {code: 0, data:{salaryInfo:{
    name: '张三',
    empNo: 'EMP001',
    netSalary: 12580.50,
    month: month,
    hireDate: '2020-03-15',
    fullDays: 22,
    legalHoliday: 1,
    attendDays: 21,
    lateEarlyMinutes: 0,
    personalLeaveHours: 0,
    sickLeaveHours: 0,
    annualLeaveHours: 8,
    paidLeaveHours: 8,
    baseSalary: 8000.00,
    bonus: 5000.00,
    paidLeaveSalary: 800.00,
    otherIncome: 0,
    incomeRemark: '项目奖金5000元',
    grossSalary: 13800.00,
    socialInsurance: 620.00,
    housingFund: 480.00,
    incomeTax: 119.50,
    electricity: 0,
    water: 0,
    otherDeduction: 0,
    deductionRemark: ''
  },confirmInfo:{confirmStatus: 1}}};
}

// ===================== 首页（登录查询）=====================
const HomePage = {
  name: 'HomePage',
  template: `
    <div class="login-page">
      <div class="login-logo"><span>💰</span></div>
      <div class="login-title">工资条查询</div>
      <div class="login-subtitle">查看您的每月薪资明细</div>
      <div class="login-card">
        <van-cell-group inset :border="false">
          <van-field
            v-model="form.empNo"
            label="工号"
            placeholder="请输入您的工号"
            clearable
            left-icon="manager-o"
          />
          <div class="login-pwd-row">
            <van-field
              v-model="form.password"
              :type="showLoginPwd ? 'text' : 'password'"
              label="密码"
              placeholder="请输入密码"
              clearable
              left-icon="idcard"
            />
            <span class="pwd-eye" @click="showLoginPwd = !showLoginPwd">
              <van-icon :name="showLoginPwd ? 'eye' : 'eye-o'" size="20" />
            </span>
          </div>
          <van-field
            v-model="monthLabel"
            is-link
            readonly
            label="月份"
            placeholder="请选择月份"
            left-icon="calendar-o"
            @click="showMonthPicker = true"
          />
        </van-cell-group>

        <van-popup v-model:show="showMonthPicker" position="bottom" round>
          <van-picker
            :columns="monthOptions"
            @confirm="onMonthConfirm"
            @cancel="showMonthPicker = false"
            title="选择月份"
          />
        </van-popup>

        <van-button
          class="login-btn"
          type="primary"
          block
          round
          :loading="loading"
          loading-text="查询中..."
          color="#4facfe"
          @click="handleQuery"
        >查询工资条</van-button>
      </div>
      <div class="login-footer">
        <a class="pwd-link" @click="goChangePwd">修改密码 ›</a>
      </div>
    </div>
  `,
  setup() {
    const router = useRouter();
    const form = reactive({ empNo: '', password: '' });
    const selectedMonth = ref('');
    const monthLabel = ref('');
    const showMonthPicker = ref(false);
    const loading = ref(false);
    const showLoginPwd = ref(false);

    // 生成最近3个月选项
    const monthOptions = computed(() => {
      const opts = [];
      const now = new Date();
      for (let i = 0; i < 3; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i -1, 1);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const val = `${y}-${m}`;
        const label = `${y}年${d.getMonth() + 1}月`;
        opts.push({ text: label, value: val });
      }
      return opts;
    });

    // 默认选中第一个月，并从缓存读取工号
    onMounted(() => {
      if (monthOptions.value.length > 0) {
        selectedMonth.value = monthOptions.value[0].value;
        monthLabel.value = monthOptions.value[0].text;
      }
      // 从 localStorage 恢复工号
      const cachedId = localStorage.getItem('salary_employee_id');
      if (cachedId) {
        form.empNo = cachedId;
      }
    });

    function onMonthConfirm({ selectedOptions }) {
      if (selectedOptions && selectedOptions[0]) {
        selectedMonth.value = selectedOptions[0].value;
        monthLabel.value = selectedOptions[0].text;
      }
      showMonthPicker.value = false;
    }

    async function handleQuery() {
      if (!form.empNo.trim()) { vant.showToast('请输入工号'); return; }
      if (!form.password) { vant.showToast('请输入密码'); return; }
      if (!selectedMonth.value) { vant.showToast('请选择月份'); return; }

      loading.value = true;
      // 缓存工号
      localStorage.setItem('salary_employee_id', form.empNo.trim());
      try {
        let res;
        if (MOCK_MODE) {
          // 模拟请求延迟
          await new Promise(r => setTimeout(r, 800));
          res = mockSalaryData(selectedMonth.value);
        } else {
          res = await apiPost('/open/erp/st/employee/getSalaryByEmpNoAndMonth', {
            empNo: form.empNo,
            password: form.password,
            month: selectedMonth.value
          });
        }
        if(res && res.code === 0){
          const data = res?.data;
          const salaryInfo = data?.salaryInfo;  
          if(!data || !salaryInfo){
            return vant.showToast('查询结果为空');
            // return vant.showNotify({ type: 'danger', message: '查询结果为空' });
          }
          const params = {empNo: form.empNo, password: form.password, month: selectedMonth.value, data: data}
          sessionStorage.setItem('salary_detail_data', JSON.stringify(params));
          router.push({ name: 'detail' });
        }else{
            vant.showToast(res.msg || '查询失败');
        }
      } catch (e) {
        vant.showToast(e.message || '查询失败');
      } finally {
        loading.value = false;
      }
    }

    function goChangePwd() {
      if (!form.empNo.trim()) { vant.showToast('请先输入工号'); return; }
      router.push({ name: 'changePwd', query: { empNo: form.empNo.trim() } });
    }

    return { form, monthLabel, showMonthPicker, monthOptions, loading, showLoginPwd, onMonthConfirm, handleQuery, goChangePwd };
  }
};

// ===================== 工资条明细页 =====================
const DetailPage = {
  template: `
    <div class="detail-page">
      <!-- 固定顶部导航栏 -->
      <div class="detail-navbar">
        <div class="navbar-back" @click="goBack">
          <van-icon name="arrow-left" size="20" />
        </div>
        <div class="navbar-title">工资明细</div>
      </div>

      <!-- 可滚动内容区 -->
      <div class="detail-body">
        <!-- 头部薪资概览 -->
        <div class="detail-header">
          <div class="name">{{ info.salaryInfo?.xm }}</div>
        <div class="salary-label">实发工资</div>
        <div class="salary-amount">{{ formatMoney(info.salaryInfo?.user34) }}<span class="unit">元</span></div>
        <div class="month-tag">{{ formatMonth(info.salaryInfo?.no_month) }}</div>
      </div>

      <!-- 基本信息 -->
      <div class="section-card">
        <div class="section-title">基本信息</div>
        <div class="detail-row"><span class="label">工号</span><span class="value">{{ info.salaryInfo?.tbjl }}</span></div>
        <div class="detail-row"><span class="label">姓名</span><span class="value">{{ info.salaryInfo?.xm }}</span></div>
        <div class="detail-row"><span class="label">入职日期</span><span class="value">{{ formatTimestamp(info.empInfo?.bdr) }}</span></div>
      </div>

      <!-- 考勤信息 -->
      <div class="section-card">
        <div class="section-title">考勤信息</div>
        <div class="detail-row"><span class="label">满勤天数</span><span class="value">{{ info.salaryInfo?.fzsd }}</span></div>
        <div class="detail-row"><span class="label">法定假天数</span><span class="value">{{ info.salaryInfo?.jl }}</span></div>
        <div class="detail-row"><span class="label">出勤天数</span><span class="value">{{ info.salaryInfo?.sds }}</span></div>
        <div class="detail-row"><span class="label">迟到早退总时数</span><span class="value">{{ info.salaryInfo?.ylj }}</span></div>
        <div class="detail-row"><span class="label">事假小时数</span><span class="value">{{ info.salaryInfo?.gjj }}</span></div>
        <div class="detail-row"><span class="label">病假小时数</span><span class="value">{{ info.salaryInfo?.bsj }} </span></div>
        <div class="detail-row"><span class="label">带薪年假小时数/有薪假小时数</span><span class="value">{{ info.salaryInfo?.dk }}</span></div>
        
        <!-- 普工 -->
        <div v-if="info.empInfo?.gj == 'DL'">
            <div class="detail-row"><span class="label">绩效奖天数</span><span class="value">{{ info.salaryInfo?.kkhj }}</span></div>
            <div class="detail-row"><span class="label">夜班次数</span><span class="value">{{ info.salaryInfo?.user4 }}</span></div>
            <div class="detail-row"><span class="label">平时加班时数</span><span class="value">{{ info.salaryInfo?.user1 }}</span></div>
            <div class="detail-row"><span class="label">双休加班时数</span><span class="value">{{ info.salaryInfo?.user2 }}</span></div>
            <div class="detail-row"><span class="label">法定加班时数</span><span class="value">{{ info.salaryInfo?.user3 }}</span></div>
        </div>
    </div>

      <!-- 收入明细 -->
      <div class="section-card">
        <div class="section-title">收入明细</div>
        <div class="detail-row"><span class="label">基本工资</span><span class="value positive">{{ formatMoney(info.salaryInfo?.user12) }}</span></div>
        
        <div v-if="info.empInfo?.gj == 'IDL'">
            <div class="detail-row" v-if="info.empInfo?.gj == 'IDL'"><span class="label">岗位津贴（已包含本月加班费）</span><span class="value positive">{{ formatMoney(info.salaryInfo?.user13) }}</span></div>
            <div class="detail-row" v-if="info.empInfo?.gj == 'IDL'"><span class="label">实发等级绩效奖金</span><span class="value positive">{{ formatMoney(info.salaryInfo?.user20) }}</span></div>
        </div>
        <div v-if="info.empInfo?.gj == 'DL'">
            <div class="detail-row"><span class="label">绩效奖励</span><span class="value positive">{{ formatMoney(info.salaryInfo?.user15) }}</span></div>
            <div class="detail-row"><span class="label">夜班补贴</span><span class="value positive">{{ formatMoney(info.salaryInfo?.user16) }}</span></div>
            <div class="detail-row"><span class="label">加班费</span><span class="value positive">{{ formatMoney(info.salaryInfo?.user14) }}</span></div>
        </div>
        <div class="detail-row"><span class="label">奖金(项目奖及其他)</span><span class="value positive">{{ formatMoney(info.salaryInfo?.user21) }}</span></div>
        <div class="detail-row"><span class="label">有薪假别工资/其他（详见进项备注）</span><span class="value positive">{{ formatMoney(info.salaryInfo?.user25) }}</span></div>
        <div class="detail-row"><span class="label">进项备注</span><span class="value positive">{{ info.salaryInfo?.cuser6 }}</span></div>
        <div class="detail-row"><span class="label">应付工资</span><span class="value positive">{{ formatMoney(info.salaryInfo?.user26) }}</span></div>
      </div>

      <!-- 扣款明细 -->
      <div class="section-card">
        <div class="section-title">扣款明细</div>
        <div class="detail-row"><span class="label">社保</span><span class="value negative">-{{ formatMoney(info.salaryInfo?.user28) }}</span></div>
        <div class="detail-row"><span class="label">住房公积金</span><span class="value negative">-{{ formatMoney(info.salaryInfo?.user29) }}</span></div>
        <div class="detail-row"><span class="label">个人所得税</span><span class="value negative">-{{ formatMoney(info.salaryInfo?.user30) }}</span></div>
        <div class="detail-row" ><span class="label">电费</span><span class="value negative">-{{ formatMoney(info.salaryInfo?.user32) }}</span></div>
        <div class="detail-row" ><span class="label">水费</span><span class="value negative">-{{ formatMoney(info.salaryInfo?.user33) }}</span></div>
        <div class="detail-row" ><span class="label">其他扣款</span><span class="value negative">-{{ formatMoney(info.salaryInfo?.user31) }}</span></div>
        <div class="detail-row" ><span class="label">扣款备注</span><span class="value">{{ info.salaryInfo?.cuser7 }}</span></div>
      </div>

        <!-- 底部安全占位 -->
        <div style="height: 16px;"></div>
      </div>

      <!-- 固定底部操作栏 -->
      <div class="bottom-bar">
        <div class="bar-item" @click="goBack">
          <span class="bar-icon"><van-icon name="revoke" size="20" /></span>
          <span>返回</span>
        </div>
        <div class="bar-item" @click="handleQuestion">
          <span class="bar-icon"><van-icon name="question-o" size="20" /></span>
          <span>工资疑问</span>
        </div>
        <van-button class="confirm-btn" type="primary" round size="small" color="#4facfe" disabled v-if="info.confirmInfo?.confirmStatus == 1">
          已确认
        </van-button>
        <van-button class="confirm-btn" type="primary" round size="small" color="#4facfe" @click="handleConfirm" v-else>
          确认无误
        </van-button>

      </div>

      <!-- 工资疑问弹窗 -->
      <van-dialog
        v-model:show="showQuestionDialog"
        title="工资疑问"
        show-cancel-button
        confirm-button-text="提交"
        cancel-button-text="取消"
        @confirm="submitQuestion"
      >
        <div style="padding: 16px 24px 8px;">
          <van-field
            v-model="questionText"
            rows="3"
            autosize
            type="textarea"
            placeholder="请描述您的工资疑问..."
            maxlength="200"
            show-word-limit
          />
        </div>
      </van-dialog>
    </div>
  `,
  setup() {
    const router = useRouter();
    const route = useRoute();
    const showQuestionDialog = ref(false);
    const questionText = ref('');

    const data = JSON.parse(sessionStorage.getItem('salary_detail_data') || '{}');
    const info = reactive(data?.data || {});
    const currEmpNo = data.empNo;
    const currPassword = data.password;
    const currMonth = data.month;

    showSalaryViewTipsDialog();

    function formatMoney(val) {
      if (val === undefined || val === null) return '0.00';
      return Number(val).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function formatMonth(m) {
      if (!m) return '';
      const y = m.substring(0, 4);
      const mo = parseInt(m.substring(5, 7));
      return `${y}年${mo}月`;
    }

    function goBack() {
      router.go(-1);
    }

    function handleQuestion() {
    //   showQuestionDialog.value = true;
      vant.showDialog({
        title: '温馨提示',
        message: '如果对工资有疑问，请联系人事部 冯金宁',
        confirmButtonColor: '#4facfe',
        confirmButtonText: '好的',
      })
    //   vant.showDialog({
    //     title: '温馨提示',
    //     message: '如果对工资有疑问，请联系人事部 冯金宁',
    //     confirmButtonColor: '#4facfe',
    //     confirmButtonText: '立即联系',
    //     showCancelButton: true,
    //     cancelButtonText: '知道了',
    //   }).then(() => {
    //     window.location.href = 'tel:13800138000';
    //   }).catch(() => {});
    }

    function submitQuestion() {
      if (!questionText.value.trim()) { vant.showToast('请输入疑问内容'); return; }
      // TODO: 提交到后端
      vant.showToast({ message: '已提交，感谢您的反馈', type: 'success' });
      questionText.value = '';
    }

    async function doConfirmSalary() {
        const res = await apiPost('/open/erp/st/employee/confirmSalary', {
            empNo: currEmpNo,
            password: currPassword,
            month: currMonth,
            confirmType: 1
        });
        if(res?.code === 0){
          vant.showToast({ message: '已确认', type: 'success' });
          info.confirmInfo = Object.assign(info.confirmInfo || {}, {confirmStatus: 1})
        }else{
          vant.showToast(res?.msg || '确认失败');
        }
    }

    async function addSalaryViewRecord() {
        const res = await apiPost('/open/erp/st/employee/addSalaryViewRecord', {
            empNo: currEmpNo,
            password: currPassword,
            month: currMonth,
        });
        if(res?.code !== 0){
            console.log('添加查看记录失败：' + res?.msg);
        }
    }

    function handleConfirm() {
      vant.showDialog({
        title: '确认工资条',
        message: '确认本月工资条信息无误？',
        confirmButtonColor: '#4facfe',
        showCancelButton: true,
      }).then(() => {
        // TODO: 提交确认到后端
        // vant.showToast({ message: '已确认', type: 'success' });
        doConfirmSalary();
      }).catch(() => {});
    }

    function showSalaryViewTipsDialog() {
      const monthArr = currMonth.split('-');
      vant.showDialog({
        title: '温馨提示',
        message: `本人确认，${monthArr[0]}年${parseInt(monthArr[1])}月及以前的工资已及时、足额支付，如有异议请于三个工作日内书面向公司提出，逾期未提出视为无异议。(工资条属于敏感信息，请注意保密)`,
        confirmButtonColor: '#4facfe',
        confirmButtonText: '我知道了',
      }).then(() => {
        addSalaryViewRecord();
      }).catch(() => {});
    }

    return { info, formatMoney, formatMonth, goBack, showQuestionDialog, questionText, handleQuestion, submitQuestion, handleConfirm, formatTimestamp};
  }
};

// ===================== 修改密码页 =====================
const ChangePwdPage = {
  template: `
    <div class="pwd-page">
      <!-- 固定顶部导航栏 -->
      <div class="detail-navbar">
        <div class="navbar-back" @click="goBack">
          <van-icon name="arrow-left" size="20" />
        </div>
        <div class="navbar-title">修改密码</div>
      </div>

      <!-- 可滚动内容区 -->
      <div class="pwd-body">
        <div class="pwd-card">
          <van-cell-group :border="false">
            <van-field
              :model-value="empNo"
              label="工号"
              readonly
              left-icon="manager-o"
            />
            <div class="pwd-field-row">
              <van-field
                v-model="form.oldPassword"
                :type="showCurrentPwd ? 'text' : 'password'"
                label="当前密码"
                placeholder="请输入当前密码"
              />
              <span class="pwd-eye" @click="showCurrentPwd = !showCurrentPwd">
                <van-icon :name="showCurrentPwd ? 'eye' : 'eye-o'" size="20" />
              </span>
            </div>
            <div class="pwd-field-row">
              <van-field
                v-model="form.password"
                :type="showNewPwd ? 'text' : 'password'"
                label="新密码"
                placeholder="6位以上字母和数字组合"
              />
              <span class="pwd-eye" @click="showNewPwd = !showNewPwd">
                <van-icon :name="showNewPwd ? 'eye' : 'eye-o'" size="20" />
              </span>
            </div>
            <div class="pwd-field-row">
              <van-field
                v-model="form.confirmPwd"
                :type="showConfirmPwd ? 'text' : 'password'"
                label="确认密码"
                placeholder="请再次输入新密码"
              />
              <span class="pwd-eye" @click="showConfirmPwd = !showConfirmPwd">
                <van-icon :name="showConfirmPwd ? 'eye' : 'eye-o'" size="20" />
              </span>
            </div>
          </van-cell-group>
        </div>

        <div class="pwd-tip">
          <van-icon name="info-o" /> 密码要求：长度6位以上，必须包含字母和数字组合，不能使用过于简单的密码（如123456、aaaaaa等）。
        </div>
      </div>

      <!-- 固定底部操作栏 -->
      <div class="pwd-bottom-bar">
        <van-button plain round @click="goBack">取消</van-button>
        <van-button type="primary" round :loading="loading" loading-text="提交中..." color="#4facfe" @click="handleSubmit">确认修改</van-button>
      </div>
    </div>
  `,
  setup() {
    const router = useRouter();
    const route = useRoute();
    const empNo = route.query.empNo || '';
    const form = reactive({ oldPassword: '', password: '', confirmPwd: '' });
    const loading = ref(false);
    const showCurrentPwd = ref(false);
    const showNewPwd = ref(false);
    const showConfirmPwd = ref(false);

    function goBack() {
      router.go(-1);
    }

    function validatePwd(pwd) {
      if (pwd.length < 6) return '密码长度不能少于6位';
      if (!/[a-zA-Z]/.test(pwd)) return '密码必须包含字母';
      if (!/[0-9]/.test(pwd)) return '密码必须包含数字';
      // 检查是否过于简单
      const simplePatterns = ['123456', '654321', 'abcdef', 'aaaaaa', '111111', '000000', 'password', 'qwerty'];
      if (simplePatterns.some(p => pwd.toLowerCase().includes(p))) return '密码过于简单，请使用更复杂的组合';
      return '';
    }

    async function handleSubmit() {
      if (!form.oldPassword) { vant.showToast('请输入当前密码'); return; }
      if (!form.password) { vant.showToast('请输入新密码'); return; }

      const err = validatePwd(form.password);
      if (err) { vant.showToast(err); return; }

      if (form.password !== form.confirmPwd) { vant.showToast('两次输入的新密码不一致'); return; }

      loading.value = true;
      try {
        let res
        if (MOCK_MODE) {
          res = await new Promise(r => setTimeout(r, 800));
        } else {
          res = await apiPost('/open/erp/st/employee/updateEmployeePassword', {
            empNo: empNo,
            oldPassword: form.oldPassword,
            password: form.password
          });
        }
        if(res?.code === 0){
          vant.showToast({ message: '密码修改成功', type: 'success' });
          setTimeout(() => { router.go(-1); }, 800);
        }else{
            vant.showToast(res?.msg || '修改失败');
        }
      } catch (e) {
        vant.showToast(e.message || '修改失败');
      } finally {
        loading.value = false;
      }
    }

    return { empNo, form, loading, showCurrentPwd, showNewPwd, showConfirmPwd, goBack, handleSubmit };
  }
};

// ===================== 路由配置 =====================
const routes = [
  { path: '/', name: 'home', component: HomePage, meta: { transition: 'slide-right' } },
  { path: '/detail', name: 'detail', component: DetailPage, meta: { transition: 'slide-left' } },
  { path: '/change-pwd', name: 'changePwd', component: ChangePwdPage, meta: { transition: 'slide-left' } },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

// ===================== 创建应用 =====================
const app = createApp({});
app.use(router);
app.use(vant);
app.mount('#app');
