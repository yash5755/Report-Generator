"use client"

import { useState, useRef, useEffect } from "react"
import { 
  FileText, Upload, Download, User, Plus, Trash2, ArrowUp, ArrowDown, 
  Sparkles, BookOpen, Award, Activity, CheckCircle, AlertCircle, Calendar, 
  Code, Image as ImageIcon, ChevronRight, ChevronLeft, Loader2, Play,
  Lock, Unlock
} from "lucide-react"
import Script from "next/script"

// Types matching the python models
interface Student {
  name: string
  usn: string
  section: string
}

interface Guide {
  name: string
  designation: string
  department: string
}

interface SectionCache {
  title: string
  content: string
}

const DEFAULT_SECTIONS = [
  "abstract", "introduction", "objectives", "system_analysis", "algorithm",
  "technologies", "database_schema", "screenshots", "conclusion", "future_scope", "references"
]

const SECTION_DEFAULTS: Record<string, { title: string; placeholder: string; type: string }> = {
  abstract: { 
    title: "ABSTRACT", 
    placeholder: "Provide a brief summary of your OEE project (e.g. goals, technology stack, final outcome).",
    type: "Standard Text Section"
  },
  introduction: { 
    title: "1. INTRODUCTION", 
    placeholder: "Introduce the problem area, motivation, and outline of the experiment.",
    type: "Standard Text Section"
  },
  objectives: { 
    title: "OBJECTIVES", 
    placeholder: "Enter project objectives (one item per line).\nExample:\nDesign a normalized database schema\nBuild a responsive frontend",
    type: "List Section (newline separated)"
  },
  system_analysis: { 
    title: "2. SYSTEM ANALYSIS AND DESIGN", 
    placeholder: "Detail the system architecture, design decisions, modules, and modeling details.",
    type: "Standard Text Section"
  },
  algorithm: { 
    title: "3. IMPLEMENTATION", 
    placeholder: "Explain the implementation steps, core algorithms, and processing details.",
    type: "Standard Text Section"
  },
  technologies: { 
    title: "TECHNOLOGIES USED", 
    placeholder: "Enter technologies used (one item per line).\nExample:\nMySQL 8.0 - Relational Database\nPython 3.9 - Backend Development",
    type: "List Section (newline separated)"
  },
  database_schema: { 
    title: "ER DIAGRAM AND DATABASE SCHEMA", 
    placeholder: "Describe the primary database tables, relational schemas, keys, constraints, and indexes.",
    type: "Standard Text Section"
  },
  screenshots: { 
    title: "4. SCREENSHOTS AND DISCUSSION", 
    placeholder: "Add text explaining interface pages. Insert uploaded screenshots here using the 'Insert Image' helper.",
    type: "Standard Text Section"
  },
  conclusion: { 
    title: "5. CONCLUSION AND FUTURE SCOPE", 
    placeholder: "Summarize findings, challenges met, and final working model features.",
    type: "Standard Text Section"
  },
  future_scope: { 
    title: "FUTURE SCOPE", 
    placeholder: "List potential future improvements or features to expand this project.",
    type: "Standard Text Section"
  },
  references: { 
    title: "6. REFERENCES", 
    placeholder: "Enter academic references or documentation links (one item per line).\nExample:\nSilberschatz, A., Korth, H. F. (2020). Database System Concepts.",
    type: "List Section (newline separated)"
  }
}

export default function Page() {
  const [activeStep, setActiveStep] = useState(0)
  
  // State variables for form input fields
  const [projectTitle, setProjectTitle] = useState("")
  const [subjectName, setSubjectName] = useState("")
  const [subjectCode, setSubjectCode] = useState("")
  const [department, setDepartment] = useState("Computer Science & Engineering")
  const [semester, setSemester] = useState("6")
  const [academicYear, setAcademicYear] = useState("")
  const [courseOutcome, setCourseOutcome] = useState("")
  const [programOutcomes, setProgramOutcomes] = useState("")
  const [pso, setPso] = useState("")
  const [sdg, setSdg] = useState("")

  // Guide state
  const [guide, setGuide] = useState<Guide>({
    name: "",
    designation: "Assistant Professor",
    department: "Computer Science & Engineering"
  })

  // Students state (min 2, max 4)
  const [students, setStudents] = useState<Student[]>([
    { name: "", usn: "", section: "" },
    { name: "", usn: "", section: "" }
  ])

  // Sections order & cache states
  const [sectionsOrder, setSectionsOrder] = useState<string[]>(DEFAULT_SECTIONS)
  const [sectionsCache, setSectionsCache] = useState<Record<string, SectionCache>>(() => {
    const initial: Record<string, SectionCache> = {}
    DEFAULT_SECTIONS.forEach(id => {
      initial[id] = {
        title: SECTION_DEFAULTS[id].title,
        content: ""
      }
    })
    return initial
  })
  
  const [activeSectionId, setActiveSectionId] = useState<string>("abstract")
  const [isGenerating, setIsGenerating] = useState<string | null>(null) // "docx", "pdf", "preview" or null
  const [uploadingImage, setUploadingImage] = useState(false)
  const [notification, setNotification] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null)

  // Auth & Preview States
  const [user, setUser] = useState<{ name: string; email: string; avatar: string } | null>(null)
  const [showPreviewModal, setShowPreviewModal] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null)
  // Sign-in gate modal: shown when user clicks Preview but is not signed in
  const [showSignInGateModal, setShowSignInGateModal] = useState(false)

  // Dark/Light Theme state (defaults to light mode, matches awsclubgeu theme options)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("theme")
      return saved ? saved === "dark" : false
    }
    return false
  })

  const fileInputRef = useRef<HTMLInputElement>(null)
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null)
  const pendingDownloadFormatRef = useRef<"pdf" | "docx" | null>(null)
  // When true, after sign-in completes we immediately run previewReport
  const pendingPreviewRef = useRef<boolean>(false)

  // Google Client ID Settings
  const [googleClientId, setGoogleClientId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("google_client_id")
      const envVal = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
      // If stored is "mock" but a real client ID is configured in the environment,
      // override and migrate the user to the real integrated client ID automatically.
      if (stored === "mock" && envVal && envVal !== "mock") {
        return envVal
      }
      return stored || envVal || "342479452345-38u75vdaikut700ncf7qisp8kfpmoadt.apps.googleusercontent.com"
    }
    return ""
  })
  const [showSettingsModal, setShowSettingsModal] = useState(false)
  const [tempClientId, setTempClientId] = useState(googleClientId)

  // Pro Subscription States
  const [showProModal, setShowProModal] = useState(false)
  const [proModalTab, setProModalTab] = useState<"upi" | "card">("upi")
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [checkoutSuccess, setCheckoutSuccess] = useState(false)
  const [selectedPlan, setSelectedPlan] = useState<"semester" | "annual">("semester")
  const [upiIdInput, setUpiIdInput] = useState("")
  const [cardNumberInput, setCardNumberInput] = useState("")
  const [cardExpiryInput, setCardExpiryInput] = useState("")
  const [cardCvvInput, setCardCvvInput] = useState("")

  // Add custom section modal state
  const [showAddSectionModal, setShowAddSectionModal] = useState(false)
  const [newSectionTitle, setNewSectionTitle] = useState("")

  // Google OAuth Popup simulator
  // JWT payload decoding helper
  const decodeJwt = (token: string) => {
    try {
      const base64Url = token.split(".")[1]
      const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/")
      const jsonPayload = decodeURIComponent(
        window.atob(base64)
          .split("")
          .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
          .join("")
      )
      return JSON.parse(jsonPayload)
    } catch (e) {
      console.error("JWT decode error:", e)
      return null
    }
  }

  // Real Google Auth credential handler
  const handleCredentialResponse = (response: any) => {
    const payload = decodeJwt(response.credential)
    if (payload) {
      const userData = {
        name: payload.name,
        email: payload.email,
        avatar: payload.picture
      }
      setUser(userData)
      setShowSettingsModal(false)
      setShowSignInGateModal(false)
      triggerNotification(`Signed in as ${userData.name}`, "success")

      // If user clicked Preview before signing in, resume preview generation now
      if (pendingPreviewRef.current) {
        pendingPreviewRef.current = false
        setTimeout(() => {
          previewReportForUser(userData)
        }, 400)
        return
      }

      // Handle pending download if applicable
      if (pendingDownloadFormatRef.current) {
        const pendingFormat = pendingDownloadFormatRef.current
        pendingDownloadFormatRef.current = null
        setTimeout(() => {
          handleDownloadRef.current?.(pendingFormat, userData)
        }, 300)
      }
    }
  }

  // Google SDK initialization
  const initGoogleAuth = () => {
    if (typeof window !== "undefined" && (window as any).google && googleClientId && googleClientId !== "mock") {
      try {
        ;(window as any).google.accounts.id.initialize({
          client_id: googleClientId,
          callback: handleCredentialResponse,
          auto_select: false,
          cancel_on_tap_outside: true
        })
        
        // Render the sign-in button in header if container renders
        const headerBtn = document.getElementById("google-signin-btn-header")
        if (headerBtn) {
          ;(window as any).google.accounts.id.renderButton(headerBtn, {
            theme: "dark",
            size: "medium",
            type: "standard",
            shape: "pill"
          })
        }

        // Render the sign-in button in settings if container renders
        const btnContainer = document.getElementById("google-signin-btn-container")
        if (btnContainer) {
          ;(window as any).google.accounts.id.renderButton(btnContainer, {
            theme: "dark",
            size: "large",
            width: 320
          })
        }

        // Render the sign-in button in preview modal if container renders
        const previewBtn = document.getElementById("google-signin-btn-preview")
        if (previewBtn) {
          ;(window as any).google.accounts.id.renderButton(previewBtn, {
            theme: "dark",
            size: "large",
            width: 270
          })
        }

        // Render the sign-in button in the sign-in gate modal
        const gateBtn = document.getElementById("google-signin-btn-gate")
        if (gateBtn) {
          ;(window as any).google.accounts.id.renderButton(gateBtn, {
            theme: "outline",
            size: "large",
            width: 320,
            text: "continue_with"
          })
        }
      } catch (err) {
        console.error("Google accounts initialize error:", err)
      }
    }
  }

  // Google Sign In trigger flow
  const startGoogleSignIn = () => {
    if (!googleClientId) {
      triggerNotification("Google Client ID is not configured in .env.local", "error")
      return
    }

    if (googleClientId === "mock") {
      triggerMockGoogleSignIn()
      return
    }

    if (typeof window !== "undefined" && (window as any).google) {
      try {
        ;(window as any).google.accounts.id.prompt((notification: any) => {
          if (notification.isNotDisplayed()) {
            console.log("One tap prompt suppressed or not displayed")
            triggerNotification("Please click the Sign In button at the top right of the page", "info")
          }
        })
      } catch (err) {
        console.error("Google accounts id prompt error:", err)
        triggerNotification("Google Sign-In API error. Please use the button at the top header.", "error")
      }
    } else {
      triggerNotification("Google Sign-In API is loading. Please try again.", "info")
    }
  }

  // Simulated Google Sign In Popup (Mock Demo accounts)
  const triggerMockGoogleSignIn = () => {
    const w = 500
    const h = 600
    const left = window.screenX + (window.outerWidth - w) / 2
    const top = window.screenY + (window.outerHeight - h) / 2
    
    const popup = window.open("", "GoogleSignIn", `width=${w},height=${h},left=${left},top=${top}`)
    if (popup) {
      popup.document.write(`
        <html>
          <head>
            <title>Sign in - Google Accounts</title>
            <link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500&display=swap" rel="stylesheet">
            <style>
              body {
                font-family: 'Roboto', sans-serif;
                background-color: #0f172a;
                color: #e2e8f0;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                margin: 0;
                height: 100vh;
              }
              .card {
                background: #1e293b;
                border: 1px solid #334155;
                border-radius: 16px;
                padding: 40px;
                width: 340px;
                text-align: center;
                box-shadow: 0 10px 25px -5px rgba(0,0,0,0.3);
              }
              .logo {
                width: 32px;
                height: 32px;
                margin-bottom: 20px;
              }
              h1 {
                font-size: 22px;
                font-weight: 500;
                margin: 0 0 8px 0;
                color: #f1f5f9;
              }
              .subtitle {
                font-size: 14px;
                color: #94a3b8;
                margin: 0 0 24px 0;
              }
              .account-item {
                display: flex;
                align-items: center;
                padding: 12px;
                border: 1px solid #334155;
                margin-bottom: 12px;
                cursor: pointer;
                border-radius: 12px;
                transition: all 0.2s;
                text-align: left;
              }
              .account-item:hover {
                background: #334155;
                border-color: #6366f1;
              }
              .avatar {
                width: 36px;
                height: 36px;
                border-radius: 50%;
                background: #4f46e5;
                color: white;
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: bold;
                margin-right: 12px;
                font-size: 14px;
              }
              .details {
                display: flex;
                flex-direction: column;
              }
              .name {
                font-size: 13px;
                font-weight: 600;
                color: #f1f5f9;
              }
              .email {
                font-size: 11px;
                color: #94a3b8;
              }
              .spinner {
                border: 3px solid #334155;
                border-top: 3px solid #6366f1;
                border-radius: 50%;
                width: 32px;
                height: 32px;
                animation: spin 1s linear infinite;
                margin-bottom: 16px;
              }
              @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
              }
            </style>
          </head>
          <body>
            <div class="card">
              <svg class="logo" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285f4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34a853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#fbbc05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#ea4335"/>
              </svg>
              <h1>Sign in with Google</h1>
              <p class="subtitle">to continue to VVCE Report Generator</p>
              
              <div class="account-item" onclick="selectAccount('Aditya Sharma', 'aditya.sharma@vvce.ac.in', 'A')">
                <div class="avatar" style="background:#ea4335">A</div>
                <div class="details">
                  <span class="name">Aditya Sharma</span>
                  <span class="email">aditya.sharma@vvce.ac.in</span>
                </div>
              </div>
              <div class="account-item" onclick="selectAccount('Bhavna Singh', 'bhavna@vvce.ac.in', 'B')">
                <div class="avatar" style="background:#34a853">B</div>
                <div class="details">
                  <span class="name">Bhavna Singh</span>
                  <span class="email">bhavna.singh@vvce.ac.in</span>
                </div>
              </div>
              <div class="account-item" onclick="selectAccount('VVCE Student', 'student@vvce.ac.in', 'V')">
                <div class="avatar" style="background:#4285f4">V</div>
                <div class="details">
                  <span class="name">VVCE Student</span>
                  <span class="email">student@vvce.ac.in</span>
                </div>
              </div>
            </div>
            
            <script>
              function selectAccount(name, email, initial) {
                document.querySelector('.card').innerHTML = \`
                  <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding: 40px 0;">
                    <div class="spinner"></div>
                    <h2 style="font-size:18px; margin: 12px 0 8px 0; color:#f1f5f9; font-weight:500;">Signing you in...</h2>
                    <p style="font-size:12px; color:#94a3b8; margin:0;">Connecting to VVCE Report Generator</p>
                  </div>
                \`;
                
                setTimeout(() => {
                  window.opener.postMessage({
                    type: 'GOOGLE_SIGN_IN_SUCCESS',
                    user: { name, email, avatar: 'https://api.dicebear.com/7.x/initials/svg?seed=' + initial }
                  }, '*');
                  window.close();
                }, 800);
              }
            </script>
          </body>
        </html>
      `)
    }
  }

  const handleDownloadRef = useRef<any>(null)
  
  // Auth message listener hook for mock popup
  useEffect(() => {
    const handleAuthMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === "GOOGLE_SIGN_IN_SUCCESS") {
        const signedInUser = event.data.user
        setUser(signedInUser)
        setShowSignInGateModal(false)
        triggerNotification(`Signed in as ${signedInUser.name}`, "success")

        // If user clicked Preview before signing in, resume preview generation now
        if (pendingPreviewRef.current) {
          pendingPreviewRef.current = false
          setTimeout(() => {
            previewReportForUser(signedInUser)
          }, 400)
          return
        }

        // Post-auth automatic download trigger if a format was pending
        if (pendingDownloadFormatRef.current) {
          const pendingFormat = pendingDownloadFormatRef.current
          pendingDownloadFormatRef.current = null
          setTimeout(() => {
            handleDownloadRef.current?.(pendingFormat, signedInUser)
          }, 300)
        }
      }
    }
    window.addEventListener("message", handleAuthMessage)
    return () => window.removeEventListener("message", handleAuthMessage)
  }, [])

  // Google OAuth configuration update trigger — re-render buttons whenever relevant modals open
  useEffect(() => {
    const timer = setTimeout(() => {
      initGoogleAuth()
    }, 100)
    return () => clearTimeout(timer)
  }, [showPreviewModal, showSettingsModal, showSignInGateModal, googleClientId, user])

  // Limit check helper
  const getGenLimitInfo = (currentUser = user) => {
    let count = 0
    let key = "device_gen_count"
    
    if (typeof window !== "undefined") {
      if (currentUser) {
        key = "user_gen_count_" + btoa(currentUser.email)
        count = parseInt(localStorage.getItem(key) || "0", 10)
      } else {
        count = parseInt(localStorage.getItem("device_gen_count") || "0", 10)
      }
    }
    
    const isPro = typeof window !== "undefined" && localStorage.getItem("user_is_pro") === "true"
    return { count, limit: 1, isPro, key }
  }

  // Increment report count limit helper
  const incrementGenCount = (currentUser = user) => {
    if (typeof window === "undefined") return
    
    const isPro = localStorage.getItem("user_is_pro") === "true"
    if (isPro) return
    
    const dCount = parseInt(localStorage.getItem("device_gen_count") || "0", 10)
    localStorage.setItem("device_gen_count", (dCount + 1).toString())
    
    if (currentUser) {
      const uKey = "user_gen_count_" + btoa(currentUser.email)
      const uCount = parseInt(localStorage.getItem(uKey) || "0", 10)
      localStorage.setItem(uKey, (uCount + 1).toString())
    }
  }

  // Show auto-dismiss notifications
  const triggerNotification = (text: string, type: "success" | "error" | "info" = "info") => {
    setNotification({ text, type })
    setTimeout(() => {
      setNotification(null)
    }, 4000)
  }

  // Pre-fill fields with sample DBMS OEE project
  const handleLoadSample = () => {
    setProjectTitle("Autonomous Schema Evolution")
    setSubjectName("Database Management System Laboratory")
    setSubjectCode("BCSDL406")
    setDepartment("Computer Science & Engineering")
    setSemester("4")
    setAcademicYear("2025-26")
    setCourseOutcome("CO3")
    setProgramOutcomes("PO3, PO5, PO8, PO9")
    setPso("PSO2")
    setSdg("SDG-9")

    setGuide({
      name: "Prof. Vineetha B Y",
      designation: "Assistant Professor",
      department: "Computer Science & Engineering"
    })

    setStudents([
      { name: "Varsha N", usn: "4VV24CS326", section: "A" },
      { name: "Vibha S", usn: "4VV24CS333", section: "A" },
      { name: "Yashas U", usn: "4VV24CS343", section: "A" },
      { name: "Yashwanth R", usn: "4VV24CS346", section: "A" }
    ])

    const sampleContent: Record<string, string> = {
      abstract: "Autonomous Schema Evolution is an intelligent database management system that automatically adapts and improves database schemas based on changing query patterns and workload behavior. Traditional database systems require manual intervention from Database Administrators (DBAs) to optimize performance through indexing and schema modifications.\n\nThe proposed system continuously monitors query execution logs, identifies frequently accessed columns, analyzes workload patterns, and generates schema evolution recommendations automatically. All modifications are recorded using version control mechanisms to ensure transparency, auditability, and rollback capability.\n\nThis project demonstrates the concept of self-managing databases and highlights how automation can improve database performance while reducing administrative effort.",
      introduction: "Database systems are fundamental components of modern software applications. As applications evolve, database workloads and access patterns change significantly. To maintain performance and efficiency, database schemas often require modifications such as adding indexes, restructuring tables, or optimizing relationships.\n\nTraditionally, these changes are performed manually by Database Administrators after analyzing query logs and performance metrics. This process is time-consuming and requires expertise.\n\nAutonomous Schema Evolution introduces automation into this process by continuously monitoring query workloads, detecting optimization opportunities, and generating schema evolution recommendations. The system enables databases to adapt dynamically to changing requirements while maintaining data integrity and complete version history.",
      objectives: "• Monitor database query patterns.\n• Analyze frequently accessed columns.\n• Generate optimization suggestions automatically.\n• Maintain version control for schema changes.\n• Improve overall database performance.",
      system_analysis: "Existing System: Traditional database systems depend heavily on manual monitoring and optimization.\n\nLimitations:\n• Requires DBA intervention.\n• Time-consuming optimization process.\n• Human errors may occur.\n• Performance degradation may go unnoticed.\n\nProposed System: The proposed Autonomous Schema Evolution system automates workload analysis and schema optimization.\n\nAdvantages:\n• Automatic workload monitoring.\n• Intelligent query analysis.\n• Automatic schema evolution suggestions.\n• Complete audit trail.\n• Better performance and scalability.\n\nSystem Architecture:\nThe system consists of four major modules:\n1. Workload Monitoring Module - Captures and stores executed SQL queries in Query_Log.\n2. Pattern Analysis Module - Analyzes query logs and identifies frequently used columns.\n3. Schema Evolution Engine - Generates schema optimization recommendations.\n4. Version Management Module - Maintains schema version history and audit logs.",
      algorithm: "Step 1: Read recent query logs.\nStep 2: Extract columns from WHERE clauses.\nStep 3: Count column access frequency.\nStep 4: Check existing indexes.\nStep 5: If frequency ≥ 3 and index does not exist: Generate evolution recommendation.\nStep 6: Store recommendation in Evolution_Action.\nStep 7: Apply modification after approval.\nStep 8: Record changes in Schema_Version.",
      technologies: "• Component | Technology\n• Frontend | React.js\n• Backend | Node.js\n• API Framework | Express.js\n• Database | MySQL\n• Styling | CSS\n• Version Control | Custom Schema Version Module",
      database_schema: "Database Tables:\n1. User - Stores user and administrator information.\n   Attributes: user_id (PK), username, role\n2. Query_Log - Stores executed query details.\n   Attributes: query_id (PK), query_text, execution_time, timestamp, user_id (FK)\n3. Schema_Version - Stores schema version information.\n   Attributes: version_id (PK), status, created_at, user_id (FK)\n4. Evolution_Action - Stores generated schema modifications.\n   Attributes: action_id (PK), action_type, sql_statement, version_id (FK)\n5. Table_Metadata - Stores database table information.\n   Attributes: table_id (PK), table_name\n6. Column_Metadata - Stores column information for schema tracking.\n   Attributes: column_id (PK), table_id (FK), column_name\n\nRelationships:\nUser → Query_Log (1:M)\nUser → Schema_Version (1:M)\nSchema_Version → Evolution_Action (1:M)\nTable_Metadata → Column_Metadata (1:M)",
      screenshots: "Below are the screenshots showing the database monitoring dashboard, query execution terminal, and evolution recommendations application interface.\n[IMAGE: reports/vvce_logo.jpeg|Autonomous Schema Evolution Dashboard]",
      conclusion: "The Autonomous Schema Evolution project successfully demonstrates how databases can intelligently adapt to changing workloads. By monitoring query behavior, analyzing access patterns, and generating optimization recommendations automatically, the system reduces administrative effort while improving database performance.\n\nThe project introduces the concept of self-managing databases and provides a practical demonstration of automated schema optimization techniques.",
      future_scope: "• Fully automatic schema deployment.\n• Machine learning-based recommendation engine.\n• Automatic rollback support.\n• Cloud database integration.\n• Support for PostgreSQL and Oracle databases.\n• Predictive workload analysis.",
      references: "1. Elmasri, R., and Navathe, S. B., Fundamentals of Database Systems.\n2. Silberschatz, A., Korth, H., and Sudarshan, S., Database System Concepts.\n3. MySQL Official Documentation.\n4. React.js Documentation.\n5. Node.js Documentation.\n6. Express.js Documentation.\n7. Oracle Autonomous Database Documentation.\n8. Research Papers on Autonomous Databases and Schema Evolution."
    }

    const updated = { ...sectionsCache }
    Object.keys(sampleContent).forEach(key => {
      if (updated[key]) {
        updated[key].content = sampleContent[key]
      }
    })
    setSectionsCache(updated)
    setSectionsOrder(DEFAULT_SECTIONS)
    setActiveSectionId("abstract")

    triggerNotification("Sample Autonomous Schema Evolution data loaded successfully!", "success")
  }

  // Handle dynamic student modifications
  const addStudent = () => {
    if (students.length < 4) {
      setStudents([...students, { name: "", usn: "", section: "" }])
    } else {
      triggerNotification("Maximum 4 team members allowed", "error")
    }
  }

  const removeStudent = (index: number) => {
    if (students.length > 2) {
      const copy = [...students]
      copy.splice(index, 1)
      setStudents(copy)
    } else {
      triggerNotification("Minimum 2 team members required", "error")
    }
  }

  const updateStudent = (index: number, key: keyof Student, value: string) => {
    const copy = [...students]
    copy[index][key] = value
    setStudents(copy)
  }

  // Section cache modifications
  const handleTitleChange = (newTitle: string) => {
    setSectionsCache(prev => ({
      ...prev,
      [activeSectionId]: {
        ...prev[activeSectionId],
        title: newTitle
      }
    }))
  }

  const handleContentChange = (newContent: string) => {
    setSectionsCache(prev => ({
      ...prev,
      [activeSectionId]: {
        ...prev[activeSectionId],
        content: newContent
      }
    }))
  }

  // Section reordering buttons
  const moveSectionUp = (id: string) => {
    const idx = sectionsOrder.indexOf(id)
    if (idx > 0) {
      const copy = [...sectionsOrder]
      const temp = copy[idx]
      copy[idx] = copy[idx - 1]
      copy[idx - 1] = temp
      setSectionsOrder(copy)
    }
  }

  const moveSectionDown = (id: string) => {
    const idx = sectionsOrder.indexOf(id)
    if (idx !== -1 && idx < sectionsOrder.length - 1) {
      const copy = [...sectionsOrder]
      const temp = copy[idx]
      copy[idx] = copy[idx + 1]
      copy[idx + 1] = temp
      setSectionsOrder(copy)
    }
  }

  // Add custom section — opens inline modal instead of browser prompt
  const addCustomSection = () => {
    setNewSectionTitle("")
    setShowAddSectionModal(true)
  }

  // Confirm adding the custom section from the modal
  const confirmAddCustomSection = () => {
    const cleanTitle = newSectionTitle.trim()
    if (!cleanTitle) return
    let idx = 1
    while (sectionsOrder.includes(`custom_${idx}`)) {
      idx++
    }
    const newId = `custom_${idx}`
    setSectionsOrder(prev => [...prev, newId])
    setSectionsCache(prev => ({
      ...prev,
      [newId]: { title: cleanTitle, content: "" }
    }))
    setActiveSectionId(newId)
    setShowAddSectionModal(false)
    setNewSectionTitle("")
    triggerNotification(`Custom section "${cleanTitle}" added!`, "success")
  }

  // Delete section
  const deleteSection = (id: string) => {
    if (confirm(`Are you sure you want to delete the section "${sectionsCache[id]?.title || id}"?`)) {
      const updatedOrder = sectionsOrder.filter(item => item !== id)
      setSectionsOrder(updatedOrder)
      
      // Clean up cache
      const updatedCache = { ...sectionsCache }
      delete updatedCache[id]
      setSectionsCache(updatedCache)
      
      // Load another active section
      if (activeSectionId === id) {
        if (updatedOrder.length > 0) {
          setActiveSectionId(updatedOrder[0])
        } else {
          setActiveSectionId("")
        }
      }
      triggerNotification("Section deleted", "info")
    }
  }

  // Image Upload helper
  const handleImageUploadClick = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      const file = files[0]
      const formData = new FormData()
      formData.append("file", file)

      setUploadingImage(true)
      try {
        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData
        })

        if (!res.ok) {
          throw new Error("Failed to upload image")
        }

        const data = await res.json()
        const relativePath = data.filePath
        const caption = prompt("Enter an optional caption for this image:")?.trim() || ""
        const imgTag = caption 
          ? `\n[IMAGE: ${relativePath}|${caption}]\n`
          : `\n[IMAGE: ${relativePath}]\n`

        // Insert at cursor position in text area
        const textarea = contentTextareaRef.current
        if (textarea) {
          const start = textarea.selectionStart
          const end = textarea.selectionEnd
          const currentVal = sectionsCache[activeSectionId].content
          const newVal = currentVal.substring(0, start) + imgTag + currentVal.substring(end)
          
          handleContentChange(newVal)
          
          // Re-focus and set cursor position
          setTimeout(() => {
            textarea.focus()
            const newCursorPos = start + imgTag.length
            textarea.setSelectionRange(newCursorPos, newCursorPos)
          }, 50)
        } else {
          handleContentChange(sectionsCache[activeSectionId].content + imgTag)
        }

        triggerNotification("Image uploaded and inserted!", "success")
      } catch (err: any) {
        triggerNotification(`Upload error: ${err.message}`, "error")
      } finally {
        setUploadingImage(false)
        if (fileInputRef.current) fileInputRef.current.value = ""
      }
    }
  }

  // Helper to compile report form data payload
  const buildPayload = () => {
    const report_content: any = {
      sections_order: sectionsOrder,
      custom_sections: {}
    }

    sectionsOrder.forEach(id => {
      const isCustom = id.startsWith("custom_")
      const isList = id === "objectives" || id === "technologies" || id === "references"
      const sectionData = sectionsCache[id] || { title: "", content: "" }

      if (isCustom) {
        report_content.custom_sections[id] = {
          title: sectionData.title,
          content: sectionData.content
        }
      } else {
        if (isList) {
          report_content[id] = sectionData.content
            .split("\n")
            .map(line => line.trim())
            .filter(line => line.length > 0)
        } else {
          report_content[id] = sectionData.content
        }
        report_content[id + "_title"] = sectionData.title
      }
    })

    DEFAULT_SECTIONS.forEach(field => {
      if (!sectionsOrder.includes(field)) {
        if (field === "objectives" || field === "technologies" || field === "references") {
          report_content[field] = []
        } else {
          report_content[field] = ""
        }
        report_content[field + "_title"] = ""
      }
    })

    return {
      project_title: projectTitle,
      subject_name: subjectName,
      subject_code: subjectCode,
      department,
      semester,
      academic_year: academicYear,
      course_outcome: courseOutcome,
      program_outcomes: programOutcomes
        .split(",")
        .map(item => item.trim())
        .filter(item => item.length > 0),
      pso,
      sdg,
      guide,
      students,
      report_content
    }
  }

  // Internal: actually generate the PDF for a given user (post auth + limit checks)
  const previewReportForUser = async (currentUser: { name: string; email: string; avatar: string }) => {
    if (!projectTitle) {
      triggerNotification("Project Title is required to preview", "error")
      return
    }

    // Limit check — 1 free report per Google account
    const limitInfo = getGenLimitInfo(currentUser)
    if (limitInfo.count >= limitInfo.limit && !limitInfo.isPro) {
      setCheckoutSuccess(false)
      setCheckoutLoading(false)
      setShowProModal(true)
      return
    }

    setIsGenerating("preview")
    try {
      const payload = buildPayload()
      const res = await fetch("/api/generate?format=pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.details || errData.error || "Generation failed")
      }

      const blob = await res.blob()
      setPreviewBlob(blob)

      // Increment per-account limit counter on success
      incrementGenCount(currentUser)

      if (previewUrl) window.URL.revokeObjectURL(previewUrl)

      const url = window.URL.createObjectURL(blob)
      setPreviewUrl(url)
      setShowPreviewModal(true)
      triggerNotification("PDF Preview loaded successfully!", "success")
    } catch (err: any) {
      console.error(err)
      triggerNotification(`Preview error: ${err.message}`, "error")
    } finally {
      setIsGenerating(null)
    }
  }

  // Public entry point: called when the button is clicked
  // Gate 1 — Must be signed in
  // Gate 2 — Must not have exceeded the 1-report free limit
  const previewReport = async () => {
    if (!projectTitle) {
      triggerNotification("Project Title is required to preview", "error")
      return
    }

    // Gate 1: require Google sign-in first
    if (!user) {
      pendingPreviewRef.current = true
      setShowSignInGateModal(true)
      return
    }

    // Gate 2: check limit for the signed-in user
    const limitInfo = getGenLimitInfo(user)
    if (limitInfo.count >= limitInfo.limit && !limitInfo.isPro) {
      setCheckoutSuccess(false)
      setCheckoutLoading(false)
      setShowProModal(true)
      return
    }

    await previewReportForUser(user)
  }


  // Handle document downloads with Google Sign-in wall
  const handleDownload = async (format: "docx" | "pdf", currentUser = user) => {
    if (!currentUser) {
      pendingDownloadFormatRef.current = format
      startGoogleSignIn()
      return
    }

    if (format === "pdf") {
      if (!previewBlob) {
        triggerNotification("No generated report file found", "error")
        return
      }
      const url = window.URL.createObjectURL(previewBlob)
      const a = document.createElement("a")
      a.href = url
      a.download = `${projectTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_report.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      triggerNotification("PDF report downloaded successfully!", "success")
    } else {
      // Limits check for Word generation
      const limitInfo = getGenLimitInfo(currentUser)
      if (limitInfo.count >= limitInfo.limit && !limitInfo.isPro) {
        setCheckoutSuccess(false)
        setCheckoutLoading(false)
        setShowProModal(true)
        return
      }

      setIsGenerating("docx")
      try {
        const payload = buildPayload()
        const res = await fetch("/api/generate?format=docx", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        })

        if (!res.ok) {
          const errData = await res.json()
          throw new Error(errData.details || errData.error || "Word generation failed")
        }

        const blob = await res.blob()
        
        // Increment limits count on success
        incrementGenCount(currentUser)

        const url = window.URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `${projectTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_report.docx`
        document.body.appendChild(a)
        a.click()
        a.remove()
        window.URL.revokeObjectURL(url)
        triggerNotification("Word (DOCX) report downloaded successfully!", "success")
      } catch (err: any) {
        console.error(err)
        triggerNotification(`Word generation error: ${err.message}`, "error")
      } finally {
        setIsGenerating(null)
      }
    }
  }

  const closePreview = () => {
    setShowPreviewModal(false)
    if (previewUrl) {
      window.URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
    }
    setPreviewBlob(null)
  }

  handleDownloadRef.current = handleDownload

  // Synchronize state with HTML classes dynamically (defaulting to dark mode)
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark")
      document.documentElement.classList.remove("light")
      if (typeof window !== "undefined") {
        localStorage.setItem("theme", "dark")
      }
    } else {
      document.documentElement.classList.add("light")
      document.documentElement.classList.remove("dark")
      if (typeof window !== "undefined") {
        localStorage.setItem("theme", "light")
      }
    }
  }, [isDarkMode])

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased relative overflow-hidden pb-12 selection:bg-indigo-600 selection:text-white" style={{ backgroundColor: 'var(--surface-page)', color: 'var(--text-primary)' }}>
      {/* Background glowing decorations */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-indigo-900/20 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[60%] rounded-full bg-violet-900/10 blur-[150px] pointer-events-none" />
      <div className="absolute top-[30%] right-[10%] w-[30%] h-[30%] rounded-full bg-cyan-900/10 blur-[100px] pointer-events-none" />

      {/* Dynamic inline notification */}
      {notification && (
        <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-4 rounded-xl border shadow-2xl backdrop-blur-md animate-in slide-in-from-bottom duration-300 ${
          notification.type === "success" 
            ? "bg-emerald-950/80 border-emerald-500/50 text-emerald-300"
            : notification.type === "error"
            ? "bg-rose-950/80 border-rose-500/50 text-rose-300"
            : "bg-indigo-950/80 border-indigo-500/50 text-indigo-300"
        }`}>
          {notification.type === "success" && <CheckCircle className="size-5 shrink-0 text-emerald-400" />}
          {notification.type === "error" && <AlertCircle className="size-5 shrink-0 text-rose-400" />}
          {notification.type === "info" && <Sparkles className="size-5 shrink-0 text-indigo-400" />}
          <span className="text-sm font-medium">{notification.text}</span>
        </div>
      )}

      {/* Header */}
      <header className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-4 sm:pt-8 sm:pb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-6" style={{ borderBottom: '1px solid var(--border-default)' }}>
        <div className="flex items-center gap-4">
          <div className="size-12 rounded-xl bg-gradient-to-tr from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/20 shrink-0">
            <BookOpen className="size-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight title-gradient">
              VVCE OEE Report Generator
            </h1>
            <p className="text-xs sm:text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
              Vidyavardhaka College of Engineering
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-4 shrink-0 flex-wrap">
          <button 
            onClick={handleLoadSample}
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-xl transition duration-200 shadow-sm"
            style={{ color: 'var(--primary-accent)', backgroundColor: 'rgba(255,153,0,0.08)', border: '1px solid rgba(255,153,0,0.2)' }}
          >
            <Sparkles className="size-3.5 sm:size-4" />
            <span className="hidden xs:inline">Load Sample</span>
            <span className="xs:hidden">Sample</span>
          </button>

          {/* Theme switcher button */}
          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-2 sm:p-2.5 rounded-xl transition duration-200 shrink-0 flex items-center justify-center"
            style={{ color: isDarkMode ? '#f59e0b' : '#6d28d9', backgroundColor: 'var(--surface-elevated)', border: '1px solid var(--border-default)' }}
            title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {isDarkMode ? (
              <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 9H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z" />
              </svg>
            ) : (
              <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            )}
          </button>
          
          <div className="h-6 w-px hidden sm:block" style={{ backgroundColor: 'var(--border-default)' }} />
          
          {user ? (
            <div className="flex items-center gap-2 sm:gap-3 px-2 sm:px-3 py-1.5 rounded-2xl animate-in fade-in duration-300" style={{ backgroundColor: 'var(--surface-elevated)', border: '1px solid var(--border-default)' }}>
              <img src={user.avatar} alt={user.name} className="size-7 sm:size-8 rounded-full border border-indigo-500/30 shrink-0" />
              <div className="hidden lg:flex flex-col text-left">
                <span className="text-xs font-bold line-clamp-1" style={{ color: 'var(--text-primary)' }}>{user.name}</span>
                <span className="text-[9px] font-medium line-clamp-1" style={{ color: 'var(--text-muted)' }}>{user.email}</span>
              </div>
              <div className="h-4 w-px hidden lg:block" style={{ backgroundColor: 'var(--border-default)' }} />
              <button 
                onClick={() => {
                  setUser(null)
                  triggerNotification("Signed out successfully", "info")
                }}
                className="text-xs font-bold text-rose-500 hover:text-rose-400 transition duration-150"
              >
                Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {googleClientId === "mock" ? (
                <button
                  onClick={startGoogleSignIn}
                  className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-bold rounded-xl transition duration-200 shadow-sm"
                  style={{ color: 'var(--text-primary)', backgroundColor: 'var(--surface-elevated)', border: '1px solid var(--border-default)' }}
                >
                  <svg className="size-3.5 shrink-0" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285f4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34a853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#fbbc05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#ea4335"/>
                  </svg>
                  <span className="hidden sm:inline">Sign in</span>
                  <span className="sm:hidden">Sign In</span>
                </button>
              ) : (
                <div id="google-signin-btn-header" className="min-h-[36px] flex items-center"></div>
              )}
            </div>
          )}

          <div className="h-6 w-px hidden sm:block" style={{ backgroundColor: 'var(--border-default)' }} />
          <div className="items-center gap-2 hidden sm:flex">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: 'var(--primary-accent)' }}></span>
              <span className="relative inline-flex rounded-full h-2 w-2" style={{ backgroundColor: 'var(--primary-accent)' }}></span>
            </span>
            <span className="text-[10px] font-bold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>Active</span>
          </div>
        </div>
      </header>

      {/* Main content area */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        
        {/* Step Indicator Panel */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 mb-6 sm:mb-8">
          {[
            { label: "Project Info", icon: FileText, desc: "Subject Outcomes & SDG" },
            { label: "Team Members", icon: User, desc: "Student Details (2-4)" },
            { label: "Guide Info", icon: Award, desc: "Teacher & Designation" },
            { label: "Report Content", icon: Activity, desc: "Reorder & Edit Sections" }
          ].map((step, idx) => {
            const StepIcon = step.icon
            const isCompleted = activeStep > idx
            const isActive = activeStep === idx
            return (
              <button
                key={idx}
                onClick={() => setActiveStep(idx)}
                className="p-2.5 sm:p-4 rounded-xl sm:rounded-2xl text-left transition-all duration-300 relative group overflow-hidden"
                style={{
                  backgroundColor: isActive ? 'var(--surface-elevated)' : 'var(--surface-card)',
                  border: isActive 
                    ? '1px solid var(--primary-accent)'
                    : isCompleted 
                    ? '1px solid var(--border-default)'
                    : '1px solid var(--border-subtle)',
                  opacity: !isActive && !isCompleted ? 0.7 : 1,
                  boxShadow: isActive ? '0 0 0 1px rgba(var(--primary-accent), 0.05)' : 'none'
                }}
              >
                {isActive && (
                  <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-indigo-500 to-violet-600" />
                )}
                <div className="flex items-center gap-2 sm:gap-3">
                  <div
                    className="size-8 sm:size-10 rounded-lg sm:rounded-xl flex items-center justify-center transition duration-300 shrink-0"
                    style={{
                      backgroundColor: isActive 
                        ? 'rgba(255,153,0,0.12)'
                        : isCompleted
                        ? 'rgba(16,185,129,0.08)'
                        : 'var(--surface-muted)',
                      color: isActive 
                        ? 'var(--primary-accent)'
                        : isCompleted
                        ? '#10b981'
                        : 'var(--text-muted)'
                    }}
                  >
                    {isCompleted ? <CheckCircle className="size-4 sm:size-5" /> : <StepIcon className="size-4 sm:size-5" />}
                  </div>
                  <div>
                    <div className="text-[9px] sm:text-xs font-bold" style={{ color: 'var(--text-muted)' }}>STEP {idx + 1}</div>
                    <div className="text-xs sm:text-sm font-bold transition duration-200" style={{ color: 'var(--text-primary)' }}>{step.label}</div>
                  </div>
                </div>
              </button>
            )
          })}
        </div>

        {/* Wizard Form Panels */}
        <div className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 md:p-8 backdrop-blur-xl shadow-xl relative min-h-[400px] sm:min-h-[500px] flex flex-col justify-between gap-4 sm:gap-8" style={{ backgroundColor: 'var(--surface-card)', border: '1px solid var(--border-default)' }}>
          
          {/* STEP 1: Project Metadata */}
          {activeStep === 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-300">
              <div className="md:col-span-2">
                <h3 className="text-lg font-bold mb-2" style={{ color: 'var(--text-primary)' }}>Project Basic Information</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Fill in the primary academic codes and department outcomes for the title block.</p>
              </div>

              <div className="md:col-span-2 flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Project Title</label>
                <input 
                  type="text" 
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="e.g. Online Bookstore Management System"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                  style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Subject Name</label>
                <input 
                  type="text" 
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="e.g. Database Management System Laboratory"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                  style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Subject Code</label>
                <input 
                  type="text" 
                  value={subjectCode}
                  onChange={(e) => setSubjectCode(e.target.value)}
                  placeholder="e.g. BCSDL406"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                  style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Department</label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                  style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                >
                  <option value="Computer Science & Engineering">Computer Science & Engineering</option>
                  <option value="Information Science & Engineering">Information Science & Engineering</option>
                  <option value="Electronics & Communication Engineering">Electronics & Communication Engineering</option>
                  <option value="Mechanical Engineering">Mechanical Engineering</option>
                  <option value="Civil Engineering">Civil Engineering</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Semester</label>
                  <input 
                    type="number" 
                    min="1" 
                    max="8"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                    style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Academic Year</label>
                  <input 
                    type="text" 
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="e.g. 2024-2025"
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                    style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div className="md:col-span-2 h-px my-2" style={{ backgroundColor: 'var(--border-default)' }} />

              <div className="md:col-span-2">
                <h3 className="text-lg font-bold mb-2" style={{ color: 'var(--text-primary)' }}>Outcomes & Core Alignments</h3>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Course Outcome (CO)</label>
                <input 
                  type="text" 
                  value={courseOutcome}
                  onChange={(e) => setCourseOutcome(e.target.value)}
                  placeholder="e.g. CO1: Implement database design concepts"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                  style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Program Outcomes (PO) <span className="font-normal" style={{ color: 'var(--text-muted)' }}>(Comma separated)</span></label>
                <input 
                  type="text" 
                  value={programOutcomes}
                  onChange={(e) => setProgramOutcomes(e.target.value)}
                  placeholder="e.g. PO1, PO2, PO3"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                  style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Program Specific Outcome (PSO)</label>
                <input 
                  type="text" 
                  value={pso}
                  onChange={(e) => setPso(e.target.value)}
                  placeholder="e.g. PSO2"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                  style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>SDG Goal</label>
                <input 
                  type="text" 
                  value={sdg}
                  onChange={(e) => setSdg(e.target.value)}
                  placeholder="e.g. SDG-9"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                  style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>
          )}

          {/* STEP 2: Team Members */}
          {activeStep === 1 && (
            <div className="animate-in fade-in duration-300 flex flex-col gap-6">
              <div>
                <h3 className="text-lg font-bold mb-2" style={{ color: 'var(--text-primary)' }}>Team Members (2 to 4 Students)</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Fill in the full name, USN, and class section details for all project authors.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                {students.map((student, idx) => (
                  <div 
                    key={idx} 
                    className="p-4 sm:p-5 rounded-xl sm:rounded-2xl relative group transition-all duration-300"
                    style={{ backgroundColor: 'var(--surface-elevated)', border: '1px solid var(--border-default)' }}
                  >
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ color: 'var(--primary-accent)', backgroundColor: 'rgba(255,153,0,0.08)', border: '1px solid rgba(255,153,0,0.15)' }}>
                        STUDENT {idx + 1}
                      </span>
                      {students.length > 2 && (
                        <button 
                          onClick={() => removeStudent(idx)}
                          className="p-2 rounded-lg text-rose-500 hover:text-rose-400 hover:bg-rose-500/10 transition duration-150"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Full Name</label>
                        <input 
                          type="text" 
                          value={student.name}
                          onChange={(e) => updateStudent(idx, "name", e.target.value)}
                          placeholder="Student Name"
                          className="w-full px-3 py-2.5 rounded-xl text-xs outline-none transition duration-150"
                          style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>USN</label>
                          <input 
                            type="text" 
                            value={student.usn}
                            onChange={(e) => updateStudent(idx, "usn", e.target.value)}
                            placeholder="e.g. 4VV21CS001"
                            className="w-full px-3 py-2.5 rounded-xl text-xs outline-none transition duration-150"
                            style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Section</label>
                          <input 
                            type="text" 
                            value={student.section}
                            onChange={(e) => updateStudent(idx, "section", e.target.value)}
                            placeholder="Section"
                            className="w-full px-3 py-2.5 rounded-xl text-xs outline-none transition duration-150"
                            style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {students.length < 4 && (
                <button
                  onClick={addStudent}
                  className="w-full py-4 border-dashed rounded-2xl flex items-center justify-center gap-2 transition duration-200 group"
                  style={{ border: '2px dashed var(--border-default)', color: 'var(--text-muted)' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--primary-accent)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--primary-accent)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-muted)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-default)'; }}
                >
                  <Plus className="size-4 group-hover:scale-110 transition duration-150" />
                  <span className="text-sm font-bold">Add Another Team Member</span>
                </button>
              )}
            </div>
          )}

          {/* STEP 3: Guide Info */}
          {activeStep === 2 && (
            <div className="animate-in fade-in duration-300 flex flex-col gap-6">
              <div>
                <h3 className="text-lg font-bold mb-2" style={{ color: 'var(--text-primary)' }}>Faculty Guide Information</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Specify details of the mentor or professor supervising your OEE.</p>
              </div>

              <div className="p-6 rounded-2xl grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl" style={{ backgroundColor: 'var(--surface-elevated)', border: '1px solid var(--border-default)' }}>
                <div className="md:col-span-2 flex flex-col gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Guide Name</label>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold select-none px-3 py-3 rounded-xl" style={{ color: 'var(--text-secondary)', backgroundColor: 'var(--surface-muted)', border: '1px solid var(--border-default)' }}>Prof. / Dr.</span>
                    <input 
                      type="text" 
                      value={guide.name}
                      onChange={(e) => setGuide({ ...guide, name: e.target.value })}
                      placeholder="Mentor Name"
                      className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-150"
                      style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Designation</label>
                  <select
                    value={guide.designation}
                    onChange={(e) => setGuide({ ...guide, designation: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-150"
                    style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                  >
                    <option value="Assistant Professor">Assistant Professor</option>
                    <option value="Associate Professor">Associate Professor</option>
                    <option value="Professor">Professor</option>
                    <option value="Lecturer">Lecturer</option>
                  </select>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Department</label>
                  <select
                    value={guide.department}
                    onChange={(e) => setGuide({ ...guide, department: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-150"
                    style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                  >
                    <option value="Computer Science & Engineering">Computer Science & Engineering</option>
                    <option value="Information Science & Engineering">Information Science & Engineering</option>
                    <option value="Electronics & Communication Engineering">Electronics & Communication Engineering</option>
                    <option value="Mechanical Engineering">Mechanical Engineering</option>
                    <option value="Civil Engineering">Civil Engineering</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Report Content Tab */}
          {activeStep === 3 && (
            <div className="animate-in fade-in duration-300 flex flex-col gap-6 h-full">
              <div>
                <h3 className="text-lg font-bold mb-2" style={{ color: 'var(--text-primary)' }}>Report Content Sections</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Rearrange heading orders, edit individual details, insert images, and add/remove custom sections dynamically.</p>
              </div>

              {/* Mobile active section select & controls */}
              {activeSectionId && (
                <div className="lg:hidden flex flex-col gap-2 w-full animate-in fade-in duration-300">
                  <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Select Active Section</label>
                  <div className="flex gap-2 w-full items-center">
                    <select 
                      value={activeSectionId} 
                      onChange={(e) => setActiveSectionId(e.target.value)}
                      className="flex-grow px-3 py-2.5 rounded-xl text-xs outline-none transition duration-150"
                      style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                    >
                      {sectionsOrder.map((id, index) => (
                        <option key={id} value={id}>
                          {index + 1}. {sectionsCache[id]?.title || id.toUpperCase()}
                        </option>
                      ))}
                    </select>

                    <div className="flex gap-1 items-center shrink-0">
                      <button 
                        onClick={() => moveSectionUp(activeSectionId)}
                        disabled={sectionsOrder.indexOf(activeSectionId) === 0}
                        className="p-2 rounded-xl border transition disabled:opacity-30 disabled:pointer-events-none"
                        style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--surface-elevated)', color: 'var(--text-muted)' }}
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button 
                        onClick={() => moveSectionDown(activeSectionId)}
                        disabled={sectionsOrder.indexOf(activeSectionId) === sectionsOrder.length - 1}
                        className="p-2 rounded-xl border transition disabled:opacity-30 disabled:pointer-events-none"
                        style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--surface-elevated)', color: 'var(--text-muted)' }}
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                      <button 
                        onClick={() => deleteSection(activeSectionId)}
                        className="p-2 rounded-xl border hover:text-rose-500 transition"
                        style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--surface-elevated)', color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>

                    <button 
                      onClick={addCustomSection}
                      className="p-2 rounded-xl border transition flex items-center justify-center shrink-0"
                      style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--surface-elevated)', color: 'var(--text-primary)' }}
                      title="Add Custom Section"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Split layout: left navigation and right details */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                
                {/* Left navigation menu */}
                <div className="hidden lg:flex lg:col-span-1 rounded-2xl p-4 flex flex-col justify-between min-h-[350px] max-h-[500px]" style={{ border: '1px solid var(--border-default)', backgroundColor: 'var(--surface-elevated)' }}>
                  <div className="flex flex-col gap-1.5 overflow-y-auto pr-1 flex-grow">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 mb-2 block" style={{ color: 'var(--text-muted)' }}>ACTIVE SECTIONS</span>
                    {sectionsOrder.map((id, index) => {
                      const isActive = activeSectionId === id
                      const sectionData = sectionsCache[id] || { title: "", content: "" }
                      const hasContent = sectionData.content.trim().length > 0
                      
                      return (
                        <div 
                          key={id}
                          className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold select-none transition duration-200"
                          style={{
                            backgroundColor: isActive ? 'rgba(255,153,0,0.08)' : 'transparent',
                            border: isActive ? '1px solid rgba(255,153,0,0.25)' : '1px solid transparent',
                            color: isActive ? 'var(--primary-accent)' : 'var(--text-secondary)'
                          }}
                        >
                          <button
                            onClick={() => setActiveSectionId(id)}
                            className="flex-grow text-left truncate mr-2"
                          >
                            <span className="text-[10px] mr-1.5 font-bold" style={{ color: 'var(--text-muted)' }}>{index + 1}</span>
                            {sectionData.title || id.toUpperCase()}
                            {hasContent && (
                              <span className="ml-1.5 inline-block size-1.5 rounded-full" style={{ backgroundColor: 'var(--primary-accent)' }} title="Contains content" />
                            )}
                          </button>

                          {/* Toolbar controls */}
                          <div className="flex items-center shrink-0">
                            <button 
                              onClick={() => moveSectionUp(id)}
                              disabled={index === 0}
                              className="p-1 rounded disabled:opacity-30 disabled:pointer-events-none transition"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <ArrowUp className="size-3" />
                            </button>
                            <button 
                              onClick={() => moveSectionDown(id)}
                              disabled={index === sectionsOrder.length - 1}
                              className="p-1 rounded disabled:opacity-30 disabled:pointer-events-none transition"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <ArrowDown className="size-3" />
                            </button>
                            <button 
                              onClick={() => deleteSection(id)}
                              className="p-1 rounded hover:text-rose-500 transition"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <Trash2 className="size-3" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <button
                    onClick={addCustomSection}
                    className="w-full py-2.5 mt-4 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold transition duration-150 shrink-0"
                    style={{ border: '2px dashed var(--border-default)', color: 'var(--text-muted)' }}
                    onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--primary-accent)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--primary-accent)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-muted)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-default)'; }}
                  >
                    <Plus className="size-3.5" />
                    Add Custom Section
                  </button>
                </div>

                {/* Right detail panel */}
                <div className="lg:col-span-2 rounded-2xl p-5 flex flex-col gap-4 min-h-[350px]" style={{ border: '1px solid var(--border-default)', backgroundColor: 'var(--surface-elevated)' }}>
                  {activeSectionId ? (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 shrink-0" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <div className="flex-grow flex flex-col gap-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Heading Title</label>
                          <input
                            type="text"
                            value={sectionsCache[activeSectionId]?.title || ""}
                            onChange={(e) => handleTitleChange(e.target.value)}
                            className="bg-transparent text-lg font-bold outline-none pb-1 py-0.5 transition duration-150"
                            style={{ color: 'var(--text-primary)', borderBottom: '1px solid var(--border-default)' }}
                          />
                        </div>
                        <div className="shrink-0 flex items-center gap-3">
                          <span className="text-[10px] font-semibold px-2.5 py-1.5 rounded-lg" style={{ color: 'var(--text-muted)', backgroundColor: 'var(--surface-muted)', border: '1px solid var(--border-subtle)' }}>
                            {activeSectionId.startsWith("custom_") 
                              ? "Custom Section" 
                              : (activeSectionId === "objectives" || activeSectionId === "technologies" || activeSectionId === "references" 
                                  ? "List Mode" 
                                  : "Text Mode")}
                          </span>

                          {/* Invisible HTML File input */}
                          <input 
                            type="file" 
                            accept="image/*"
                            ref={fileInputRef}
                            onChange={handleFileChange}
                            className="hidden"
                          />

                          <button
                            onClick={handleImageUploadClick}
                            disabled={uploadingImage}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition duration-150 disabled:opacity-50"
                            style={{ color: 'var(--primary-accent)', backgroundColor: 'rgba(255,153,0,0.08)', border: '1px solid rgba(255,153,0,0.2)' }}
                          >
                            {uploadingImage ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <ImageIcon className="size-3.5" />
                            )}
                            {uploadingImage ? "Uploading..." : "Insert Image..."}
                          </button>
                        </div>
                      </div>

                      {/* Content editor */}
                      <div className="flex-grow flex flex-col gap-1.5 min-h-[220px]">
                        <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Section Content</label>
                        <textarea
                          ref={contentTextareaRef}
                          value={sectionsCache[activeSectionId]?.content || ""}
                          onChange={(e) => handleContentChange(e.target.value)}
                          placeholder={
                            SECTION_DEFAULTS[activeSectionId]?.placeholder || 
                            "Enter the content for this custom section. Inline images can be placed at current cursor via the upload helper."
                          }
                          className="w-full flex-grow p-4 rounded-xl text-sm font-mono outline-none resize-none leading-relaxed transition"
                          style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="flex-grow flex flex-col items-center justify-center gap-2" style={{ color: 'var(--text-muted)' }}>
                      <FileText className="size-8 stroke-[1.5]" />
                      <span className="text-sm font-medium">Select a section on the left to edit content</span>
                    </div>
                  )}
                </div>

              </div>
            </div>
          )}

          {/* Action buttons footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between pt-6 gap-4 shrink-0" style={{ borderTop: '1px solid var(--border-default)' }}>
            {/* Step navigation */}
            <div className="flex items-center gap-4">
              <button
                onClick={() => setActiveStep(prev => Math.max(0, prev - 1))}
                disabled={activeStep === 0}
                className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-bold disabled:opacity-30 disabled:pointer-events-none transition duration-150"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ChevronLeft className="size-4" />
                Back
              </button>
              
              {activeStep < 3 ? (
                <button
                  onClick={() => setActiveStep(prev => Math.min(3, prev + 1))}
                  className="flex items-center gap-1.5 px-5 py-2.5 text-sm font-bold text-white rounded-xl shadow-md transition duration-150"
                  style={{ backgroundColor: 'var(--primary-accent)' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.filter = 'brightness(1.1)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.filter = 'brightness(1)'; }}
                >
                  Continue
                  <ChevronRight className="size-4" />
                </button>
              ) : (
                <div className="text-xs font-semibold select-none" style={{ color: 'var(--text-muted)' }}>
                  All fields complete! Propose exports on the right.
                </div>
              )}
            </div>

            {/* Document export triggers */}
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                onClick={previewReport}
                disabled={!!isGenerating || !projectTitle}
                className="flex-grow sm:flex-grow-0 flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-xl shadow-lg shadow-indigo-500/10 hover:shadow-indigo-500/15 active:scale-[0.98] transition duration-150 disabled:opacity-40 disabled:pointer-events-none"
              >
                {isGenerating === "preview" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Play className="size-4 fill-white text-white animate-pulse" />
                )}
                {isGenerating === "preview" ? "Generating Preview..." : "Preview & Download Report"}
              </button>
            </div>
          </div>

        </div>

        {/* Dynamic visual preview cards (bottom shelf) */}
        <div className="mt-8 sm:mt-12 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          <div className="p-5 rounded-2xl flex gap-4" style={{ backgroundColor: 'var(--surface-card)', border: '1px solid var(--border-default)' }}>
            <div className="size-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(255,153,0,0.08)', color: 'var(--primary-accent)' }}>
              <CheckCircle className="size-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold mb-1" style={{ color: 'var(--text-primary)' }}>Strict OEE Standards</h4>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>Layout conforms strictly to VVCE department norms: snuggling outer borders, Times New Roman type, and red guidelines.</p>
            </div>
          </div>

          <div className="p-5 rounded-2xl flex gap-4" style={{ backgroundColor: 'var(--surface-card)', border: '1px solid var(--border-default)' }}>
            <div className="size-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(109,40,217,0.08)', color: 'var(--secondary-accent)' }}>
              <Calendar className="size-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold mb-1" style={{ color: 'var(--text-primary)' }}>Page Number Rules</h4>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>Page numbers are automatically suppressed on Front, Index, and Abstract pages. Numeration starts snappily at page 4 as 1.</p>
            </div>
          </div>

          <div className="p-5 rounded-2xl flex gap-4" style={{ backgroundColor: 'var(--surface-card)', border: '1px solid var(--border-default)' }}>
            <div className="size-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(6,182,212,0.08)', color: '#06b6d4' }}>
              <Code className="size-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold mb-1" style={{ color: 'var(--text-primary)' }}>Dynamic Outline Mapping</h4>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>The Table of Contents (INDEX page) is dynamically computed. Sub-sections indent automatically without fragile string parsing.</p>
            </div>
          </div>
        </div>

      </section>

      {/* PDF Preview Modal */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 backdrop-blur-md animate-in fade-in duration-300" style={{ backgroundColor: 'rgba(0,0,0,0.75)' }}>
          <div className="w-full max-w-6xl h-[85vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col md:flex-row animate-in zoom-in-95 duration-300" style={{ backgroundColor: 'var(--surface-card)', border: '1px solid var(--border-default)' }}>
            {/* Left side: PDF Iframe Preview */}
            <div className="flex-grow p-4 flex flex-col relative h-[50vh] md:h-auto" style={{ backgroundColor: 'var(--surface-elevated)' }}>
              <div className="flex items-center justify-between mb-3 px-2">
                <div className="flex items-center gap-2">
                  <FileText className="size-5" style={{ color: 'var(--primary-accent)' }} />
                  <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>Generated PDF Preview</span>
                </div>
                <div className="text-xs font-semibold select-none" style={{ color: 'var(--text-muted)' }}>
                  Times New Roman • justified • double margins
                </div>
              </div>
              <div className="flex-grow rounded-2xl overflow-hidden bg-white border border-slate-800 shadow-inner relative">
                {previewUrl ? (
                  <iframe 
                    src={`${previewUrl}#toolbar=0&navpanes=0`} 
                    className="w-full h-full border-0" 
                    title="PDF Report Preview"
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-3">
                    <Loader2 className="size-8 animate-spin text-indigo-500" />
                    <span className="text-sm font-medium">Loading report preview...</span>
                  </div>
                )}
              </div>
            </div>

            {/* Right side: Sidebar actions */}
            <div className="w-full md:w-80 shrink-0 p-6 flex flex-col justify-between gap-6 overflow-y-auto" style={{ borderTop: '1px solid var(--border-default)', backgroundColor: 'var(--surface-card)' }}>
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-lg font-bold mb-1" style={{ color: 'var(--text-primary)' }}>Ready to Download?</h3>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    Verify the layout and page alignments on the left. Signing in with your student/faculty Google account is required to download files.
                  </p>
                </div>

                {/* Document Information */}
                <div className="p-4 rounded-2xl flex flex-col gap-2" style={{ backgroundColor: 'var(--surface-elevated)', border: '1px solid var(--border-default)' }}>
                  <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Document Details</div>
                  <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }} title={projectTitle || "Untitled Project"}>
                    {projectTitle || "Untitled Project"}
                  </div>
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--primary-accent)' }}>
                    Subject: {subjectCode || "N/A"}
                  </div>
                </div>

                {/* Google Auth Status Widget */}
                {user ? (
                  <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/25 flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <div className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Access Unlocked</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <img src={user.avatar} alt={user.name} className="size-9 rounded-full border border-emerald-500/30 shrink-0" />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-slate-200 truncate">{user.name}</span>
                        <span className="text-[10px] text-slate-400 truncate">{user.email}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/25 flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <Lock className="size-3.5 text-amber-500" />
                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Downloads Locked</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-normal">
                      Authentication is required. Sign in using your Google account to unlock.
                    </p>
                    {googleClientId === "mock" ? (
                      <button
                        onClick={startGoogleSignIn}
                        className="flex items-center justify-center gap-2.5 w-full py-2.5 text-xs font-bold text-slate-200 hover:text-white bg-slate-950 border border-slate-800 hover:border-slate-700/80 rounded-xl transition duration-200 shadow-sm"
                      >
                        <svg className="size-3.5" viewBox="0 0 24 24">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285f4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34a853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#fbbc05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#ea4335"/>
                        </svg>
                        Sign in with Google
                      </button>
                    ) : (
                      <div id="google-signin-btn-preview" className="min-h-[40px] flex items-center justify-center w-full"></div>
                    )}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col gap-3 mt-auto">
                <button
                  onClick={() => handleDownload("pdf")}
                  className="flex items-center justify-center gap-2 w-full py-3.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-md shadow-indigo-500/10 transition duration-150 relative overflow-hidden group"
                >
                  <Download className="size-4" />
                  Download PDF
                  {!user && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded bg-slate-950/60 group-hover:bg-slate-900 transition">
                      <Lock className="size-3 text-amber-400" />
                    </div>
                  )}
                </button>

                <button
                  onClick={() => handleDownload("docx")}
                  disabled={isGenerating === "docx"}
                  className="flex items-center justify-center gap-2 w-full py-3.5 text-sm font-bold rounded-xl transition duration-150 relative overflow-hidden group disabled:opacity-40"
                  style={{ color: 'var(--text-primary)', backgroundColor: 'var(--surface-elevated)', border: '1px solid var(--border-default)' }}
                >
                  {isGenerating === "docx" ? (
                    <Loader2 className="size-4 animate-spin" style={{ color: 'var(--primary-accent)' }} />
                  ) : (
                    <FileText className="size-4" />
                  )}
                  {isGenerating === "docx" ? "Generating Word..." : "Download Word (DOCX)"}
                  {!user && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded transition" style={{ backgroundColor: 'var(--surface-muted)' }}>
                      <Lock className="size-3 text-amber-500" />
                    </div>
                  )}
                </button>

                <button
                  onClick={closePreview}
                  className="w-full py-3 text-sm font-bold transition duration-150"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Sign-In Gate Modal ── shown when user clicks Preview without signing in */}
      {showSignInGateModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-md animate-in fade-in duration-200" style={{ backgroundColor: 'rgba(0,0,0,0.8)' }}>
          <div className="w-full max-w-sm rounded-3xl p-8 shadow-2xl flex flex-col gap-6 animate-in zoom-in-95 duration-200 relative overflow-hidden" style={{ backgroundColor: 'var(--surface-card)', border: '1px solid var(--border-default)' }}>
            {/* Glow accent */}
            <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full blur-3xl pointer-events-none" style={{ backgroundColor: 'rgba(99,102,241,0.12)' }} />
            <div className="absolute -bottom-8 -left-8 w-32 h-32 rounded-full blur-2xl pointer-events-none" style={{ backgroundColor: 'rgba(139,92,246,0.08)' }} />

            {/* Icon + title */}
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="size-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/25">
                <svg className="size-7" viewBox="0 0 24 24" fill="none">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z" fill="white" opacity="0.3"/>
                  <path d="M12 1C5.93 1 1 5.93 1 12s4.93 11 11 11 11-4.93 11-11S18.07 1 12 1zm4.29 14.29a1 1 0 01-1.42 0L12 12.41l-2.88 2.88a1 1 0 01-1.41-1.41L10.59 11 7.71 8.12A1 1 0 019.12 6.7L12 9.59l2.88-2.88a1 1 0 011.41 1.41L13.41 11l2.88 2.88a1 1 0 010 1.41z" fill="white" opacity="0"/>
                  <path d="M9 16h6v-2H9v2zm0-4h6v-2H9v2zm0-4h6V6H9v2z" fill="white" opacity="0"/>
                  <rect x="5" y="5" width="14" height="14" rx="3" fill="white" opacity="0.15"/>
                  <path d="M12 6l1.5 3H15l-2.5 4.5L14 16l-2-3.5L10 16l1.5-2.5L9 9h1.5L12 6z" fill="white"/>
                </svg>
              </div>
              <div>
                <h3 className="text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>Sign in to Continue</h3>
                <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  Create your first free report by signing in with your Google account.
                </p>
              </div>
            </div>

            {/* Benefits list */}
            <div className="flex flex-col gap-2.5">
              {[
                { icon: "🔒", text: "Your data stays private and secure" },
                { icon: "⚡", text: "Instant generation — no waiting" },
              ].map(({ icon, text }) => (
                <div key={text} className="flex items-center gap-3 px-3 py-2.5 rounded-xl" style={{ backgroundColor: 'var(--surface-elevated)', border: '1px solid var(--border-default)' }}>
                  <span className="text-base shrink-0">{icon}</span>
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{text}</span>
                </div>
              ))}
            </div>

            {/* Google Sign-In button (real SDK or mock fallback) */}
            <div className="flex flex-col items-center gap-3">
              {googleClientId && googleClientId !== "mock" ? (
                <div id="google-signin-btn-gate" className="min-h-[44px] flex items-center justify-center w-full" />
              ) : (
                <button
                  onClick={() => {
                    setShowSignInGateModal(false)
                    triggerMockGoogleSignIn()
                  }}
                  className="flex items-center justify-center gap-3 w-full py-3 text-sm font-bold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl shadow-md transition duration-200"
                >
                  <svg className="size-4 shrink-0" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285f4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34a853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#fbbc05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#ea4335"/>
                  </svg>
                  Continue with Google
                </button>
              )}
              <button
                onClick={() => {
                  pendingPreviewRef.current = false
                  setShowSignInGateModal(false)
                }}
                className="text-xs font-bold transition py-1"
                style={{ color: 'var(--text-muted)' }}
              >
                Maybe later
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Subscribe to Pro Modal */}
      {showProModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-md animate-in fade-in duration-200" style={{ backgroundColor: 'rgba(0,0,0,0.8)' }}>
          <div className="w-full max-w-md rounded-3xl p-6 md:p-8 shadow-2xl relative overflow-hidden flex flex-col gap-6 animate-in zoom-in-95 duration-200" style={{ backgroundColor: 'var(--surface-card)', border: '1px solid var(--border-default)' }}>
            <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-indigo-500/20 to-violet-500/20 blur-2xl pointer-events-none" />

            {!checkoutSuccess ? (
              <>
                <div className="text-center flex flex-col items-center gap-3">
                  <div className="size-12 rounded-2xl bg-gradient-to-tr from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
                    <Sparkles className="size-6 text-white animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold tracking-tight flex items-center justify-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                      Upgrade to ReportPro
                      <span className="text-[10px] font-extrabold tracking-wider bg-gradient-to-r from-indigo-400 to-violet-400 text-white px-2 py-0.5 rounded-full select-none">
                        PRO
                      </span>
                    </h3>
                    <p className="text-xs mt-2 leading-relaxed px-4" style={{ color: 'var(--text-muted)' }}>
                      You have reached the free report generation limit (1 report). Choose a plan to unlock unlimited document exports.
                    </p>
                  </div>
                </div>

                {/* Plan Selection */}
                <div className="grid grid-cols-2 gap-3 shrink-0">
                  <button
                    onClick={() => setSelectedPlan("semester")}
                    className="p-4 rounded-2xl text-left flex flex-col justify-between h-28 transition duration-200"
                    style={{
                      backgroundColor: selectedPlan === "semester" ? 'rgba(255,153,0,0.08)' : 'var(--surface-elevated)',
                      border: selectedPlan === "semester" ? '1px solid var(--primary-accent)' : '1px solid var(--border-default)'
                    }}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Semester Pass</span>
                    <div>
                      <span className="text-xl font-extrabold" style={{ color: 'var(--text-primary)' }}>₹49</span>
                      <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}> / semester</span>
                    </div>
                  </button>

                  <button
                    onClick={() => setSelectedPlan("annual")}
                    className="p-4 rounded-2xl text-left flex flex-col justify-between h-28 transition duration-200"
                    style={{
                      backgroundColor: selectedPlan === "annual" ? 'rgba(255,153,0,0.08)' : 'var(--surface-elevated)',
                      border: selectedPlan === "annual" ? '1px solid var(--primary-accent)' : '1px solid var(--border-default)'
                    }}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Annual Pass</span>
                      <span className="text-[8px] font-extrabold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'rgba(255,153,0,0.15)', color: 'var(--primary-accent)' }}>SAVE 20%</span>
                    </div>
                    <div>
                      <span className="text-xl font-extrabold" style={{ color: 'var(--text-primary)' }}>₹99</span>
                      <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}> / year</span>
                    </div>
                  </button>
                </div>

                {/* Payment Tabs */}
                <div className="flex" style={{ borderBottom: '1px solid var(--border-default)' }}>
                  <button
                    onClick={() => setProModalTab("upi")}
                    className="flex-grow pb-2.5 text-xs font-bold transition border-b-2"
                    style={{
                      borderColor: proModalTab === "upi" ? 'var(--primary-accent)' : 'transparent',
                      color: proModalTab === "upi" ? 'var(--primary-accent)' : 'var(--text-muted)'
                    }}
                  >
                    UPI Payment
                  </button>
                  <button
                    onClick={() => setProModalTab("card")}
                    className="flex-grow pb-2.5 text-xs font-bold transition border-b-2"
                    style={{
                      borderColor: proModalTab === "card" ? 'var(--primary-accent)' : 'transparent',
                      color: proModalTab === "card" ? 'var(--primary-accent)' : 'var(--text-muted)'
                    }}
                  >
                    Card Payment
                  </button>
                </div>

                {/* Tab content */}
                {proModalTab === "upi" ? (
                  <div className="flex flex-col gap-4 animate-in fade-in duration-200">
                    <div className="flex items-center gap-4 p-3 rounded-2xl" style={{ backgroundColor: 'var(--surface-elevated)', border: '1px solid var(--border-default)' }}>
                      <div className="size-16 bg-white p-1 rounded-lg shrink-0 flex items-center justify-center shadow-md">
                        <svg className="size-full text-slate-900" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="2" y="2" width="6" height="6" />
                          <rect x="16" y="2" width="6" height="6" />
                          <rect x="2" y="16" width="6" height="6" />
                          <path d="M9 2h2v4H9zM2 9h4v2H2zM18 9h4v2h-4zM9 18h4v2H9zM16 16h2v2h-2zM20 20h2v2h-2zM16 20h2v2h-2zM12 12h4v2h-4z" />
                        </svg>
                      </div>
                      <div className="flex flex-col text-left">
                        <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>Scan QR Code</span>
                        <span className="text-[10px] mt-1 leading-normal" style={{ color: 'var(--text-muted)' }}>
                          Scan using GPay, PhonePe, or BHIM. Or enter your UPI ID below.
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>UPI ID</label>
                      <input 
                        type="text" 
                        value={upiIdInput}
                        onChange={(e) => setUpiIdInput(e.target.value)}
                        placeholder="e.g. name@okhdfcbank"
                        className="w-full px-3 py-2.5 rounded-xl text-xs outline-none transition"
                        style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4 animate-in fade-in duration-200">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Card Number</label>
                      <input 
                        type="text" 
                        value={cardNumberInput}
                        onChange={(e) => setCardNumberInput(e.target.value)}
                        placeholder="•••• •••• •••• ••••"
                        className="w-full px-3 py-2.5 rounded-xl text-xs outline-none transition"
                        style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Expiry Date</label>
                        <input 
                          type="text" 
                          value={cardExpiryInput}
                          onChange={(e) => setCardExpiryInput(e.target.value)}
                          placeholder="MM/YY"
                          className="w-full px-3 py-2.5 rounded-xl text-xs outline-none transition"
                          style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>CVV</label>
                        <input 
                          type="password" 
                          value={cardCvvInput}
                          onChange={(e) => setCardCvvInput(e.target.value)}
                          placeholder="•••"
                          maxLength={3}
                          className="w-full px-3 py-2.5 rounded-xl text-xs outline-none transition"
                          style={{ backgroundColor: 'var(--surface-input)', border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Checkout CTA */}
                <button
                  disabled={checkoutLoading}
                  onClick={() => {
                    setCheckoutLoading(true)
                    setTimeout(() => {
                      setCheckoutLoading(false)
                      setCheckoutSuccess(true)
                      if (typeof window !== "undefined") {
                        localStorage.setItem("user_is_pro", "true")
                      }
                      triggerNotification("Upgraded to Pro successfully!", "success")
                    }, 1200)
                  }}
                  className="w-full py-3.5 text-sm font-bold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-xl shadow-lg shadow-indigo-500/10 active:scale-[0.98] transition flex items-center justify-center gap-2"
                >
                  {checkoutLoading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4 text-white" />
                  )}
                  {checkoutLoading ? "Processing secure payment..." : `Pay ₹${selectedPlan === "semester" ? "49" : "99"} & Upgrade Now`}
                </button>

                <button
                  onClick={() => setShowProModal(false)}
                  className="w-full py-2 text-xs font-bold transition"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Keep Free Version (Cancel)
                </button>
              </>
            ) : (
              <div className="text-center py-6 flex flex-col items-center gap-6 animate-in zoom-in-95 duration-300">
                <div className="size-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shadow-lg text-emerald-400">
                  <CheckCircle className="size-10 text-emerald-400 animate-bounce" />
                </div>
                <div>
                  <h3 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>Welcome to ReportPro!</h3>
                  <p className="text-xs mt-2 leading-relaxed px-4" style={{ color: 'var(--text-muted)' }}>
                    Your subscription is successfully active. Unlimited report generation and exports are now unlocked for your account.
                  </p>
                </div>
                
                <button
                  onClick={() => {
                    setShowProModal(false)
                    setTimeout(() => {
                      previewReport()
                    }, 50)
                  }}
                  className="w-full py-3.5 text-sm font-bold text-white rounded-xl shadow-lg transition"
                  style={{ backgroundColor: 'var(--primary-accent)' }}
                >
                  Continue Generating Reports
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Add Custom Section Modal ── */}
      {showAddSectionModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 backdrop-blur-md animate-in fade-in duration-200"
          style={{ backgroundColor: 'rgba(0,0,0,0.75)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowAddSectionModal(false) }}
        >
          <div
            className="w-full max-w-sm rounded-2xl p-7 shadow-2xl flex flex-col gap-5 animate-in zoom-in-95 duration-200"
            style={{ backgroundColor: 'var(--surface-card)', border: '1px solid var(--border-default)' }}
          >
            {/* Header */}
            <div className="flex items-center gap-3">
              <div
                className="size-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'rgba(255,153,0,0.12)', color: 'var(--primary-accent)' }}
              >
                <Plus className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>Add Custom Section</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Enter a title for the new section</p>
              </div>
            </div>

            {/* Input */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Section Title
              </label>
              <input
                type="text"
                autoFocus
                value={newSectionTitle}
                onChange={(e) => setNewSectionTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') confirmAddCustomSection()
                  if (e.key === 'Escape') setShowAddSectionModal(false)
                }}
                placeholder="e.g. Methodology, Results, Discussion..."
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition duration-200"
                style={{
                  backgroundColor: 'var(--surface-input)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)'
                }}
              />
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                onClick={() => setShowAddSectionModal(false)}
                className="flex-1 py-2.5 text-sm font-bold rounded-xl transition duration-150"
                style={{ color: 'var(--text-muted)', backgroundColor: 'var(--surface-elevated)', border: '1px solid var(--border-default)' }}
              >
                Cancel
              </button>
              <button
                onClick={confirmAddCustomSection}
                disabled={!newSectionTitle.trim()}
                className="flex-1 py-2.5 text-sm font-bold text-white rounded-xl shadow-md transition duration-150 disabled:opacity-40 disabled:pointer-events-none"
                style={{ backgroundColor: 'var(--primary-accent)' }}
              >
                Add Section
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google OAuth Identity Services Loader */}
      <Script 
        src="https://accounts.google.com/gsi/client" 
        onLoad={initGoogleAuth} 
        strategy="lazyOnload" 
      />
  </main>
)
}
