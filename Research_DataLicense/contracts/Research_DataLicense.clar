;; ScienceHub - Research Paper & Data Licensing Smart Contract
;; A decentralized platform for licensing research papers and datasets

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-not-found (err u101))
(define-constant err-unauthorized (err u102))
(define-constant err-already-exists (err u103))
(define-constant err-invalid-price (err u104))
(define-constant err-insufficient-funds (err u105))
(define-constant err-already-licensed (err u106))
(define-constant err-invalid-input (err u107))
(define-constant err-license-expired (err u108))

;; Data Variables
(define-data-var platform-fee-percentage uint u5) ;; 5% platform fee
(define-data-var next-paper-id uint u1)
(define-data-var next-license-id uint u1)

;; Data Maps
(define-map research-papers
  { paper-id: uint }
  {
    author: principal,
    title: (string-ascii 256),
    ipfs-hash: (string-ascii 64),
    price: uint,
    license-type: (string-ascii 32),
    is-active: bool,
    total-licenses-sold: uint,
    created-at: uint
  }
)

(define-map paper-licenses
  { license-id: uint }
  {
    paper-id: uint,
    licensee: principal,
    license-duration: uint,
    purchased-at: uint,
    is-active: bool
  }
)

(define-map user-paper-license
  { user: principal, paper-id: uint }
  {
    license-id: uint,
    expires-at: uint
  }
)

(define-map paper-citations
  { citing-paper-id: uint, cited-paper-id: uint }
  { citation-count: uint }
)

(define-map author-stats
  { author: principal }
  {
    total-papers: uint,
    total-revenue: uint,
    total-citations: uint
  }
)

(define-map paper-reviews
  { paper-id: uint, reviewer: principal }
  {
    rating: uint,
    review-text: (string-ascii 512),
    reviewed-at: uint
  }
)

;; Read-only functions

(define-read-only (get-paper (paper-id uint))
  (map-get? research-papers { paper-id: paper-id })
)

(define-read-only (get-license (license-id uint))
  (map-get? paper-licenses { license-id: license-id })
)

(define-read-only (get-user-license (user principal) (paper-id uint))
  (map-get? user-paper-license { user: user, paper-id: paper-id })
)

(define-read-only (has-valid-license (user principal) (paper-id uint) (current-time uint))
  (match (get-user-license user paper-id)
    license-info
      (if (>= (get expires-at license-info) current-time)
        (ok true)
        (ok false))
    (ok false)
  )
)

(define-read-only (get-author-stats (author principal))
  (default-to 
    { total-papers: u0, total-revenue: u0, total-citations: u0 }
    (map-get? author-stats { author: author })
  )
)

(define-read-only (get-paper-review (paper-id uint) (reviewer principal))
  (map-get? paper-reviews { paper-id: paper-id, reviewer: reviewer })
)

(define-read-only (get-platform-fee)
  (var-get platform-fee-percentage)
)

(define-read-only (calculate-platform-fee (amount uint))
  (/ (* amount (var-get platform-fee-percentage)) u100)
)

(define-read-only (get-citation-count (citing-paper-id uint) (cited-paper-id uint))
  (default-to 
    { citation-count: u0 }
    (map-get? paper-citations { citing-paper-id: citing-paper-id, cited-paper-id: cited-paper-id })
  )
)

;; Public functions

(define-public (publish-paper 
  (title (string-ascii 256))
  (ipfs-hash (string-ascii 64))
  (price uint)
  (license-type (string-ascii 32))
  (timestamp uint))
  
  (let
    (
      (paper-id (var-get next-paper-id))
    )
    
    ;; Validate inputs
    (asserts! (> price u0) err-invalid-price)
    (asserts! (> (len title) u0) err-invalid-input)
    (asserts! (> (len ipfs-hash) u0) err-invalid-input)
    
    ;; Create paper record
    (map-set research-papers
      { paper-id: paper-id }
      {
        author: tx-sender,
        title: title,
        ipfs-hash: ipfs-hash,
        price: price,
        license-type: license-type,
        is-active: true,
        total-licenses-sold: u0,
        created-at: timestamp
      }
    )
    
    ;; Update author stats
    (match (map-get? author-stats { author: tx-sender })
      existing-stats
        (map-set author-stats
          { author: tx-sender }
          {
            total-papers: (+ (get total-papers existing-stats) u1),
            total-revenue: (get total-revenue existing-stats),
            total-citations: (get total-citations existing-stats)
          }
        )
      (map-set author-stats
        { author: tx-sender }
        { total-papers: u1, total-revenue: u0, total-citations: u0 }
      )
    )
    
    ;; Increment paper ID
    (var-set next-paper-id (+ paper-id u1))
    
    (ok paper-id)
  )
)

(define-public (purchase-license 
  (paper-id uint)
  (duration uint)
  (current-time uint))
  
  (let
    (
      (paper (unwrap! (get-paper paper-id) err-not-found))
      (price (get price paper))
      (platform-fee (calculate-platform-fee price))
      (author-payment (- price platform-fee))
      (license-id (var-get next-license-id))
      (expires-at (+ current-time duration))
    )
    
    ;; Validate paper is active
    (asserts! (get is-active paper) err-not-found)
    
    ;; Check if user already has valid license
    (match (get-user-license tx-sender paper-id)
      existing-license
        (asserts! (< (get expires-at existing-license) current-time) err-already-licensed)
      true
    )
    
    ;; Transfer payment to author
    (try! (stx-transfer? author-payment tx-sender (get author paper)))
    
    ;; Transfer platform fee to contract owner
    (try! (stx-transfer? platform-fee tx-sender contract-owner))
    
    ;; Create license record
    (map-set paper-licenses
      { license-id: license-id }
      {
        paper-id: paper-id,
        licensee: tx-sender,
        license-duration: duration,
        purchased-at: current-time,
        is-active: true
      }
    )
    
    ;; Map user to license
    (map-set user-paper-license
      { user: tx-sender, paper-id: paper-id }
      {
        license-id: license-id,
        expires-at: expires-at
      }
    )
    
    ;; Update paper stats
    (map-set research-papers
      { paper-id: paper-id }
      (merge paper { total-licenses-sold: (+ (get total-licenses-sold paper) u1) })
    )
    
    ;; Update author revenue
    (let
      (
        (current-author-stats (get-author-stats (get author paper)))
      )
      (map-set author-stats
        { author: (get author paper) }
        (merge current-author-stats { total-revenue: (+ (get total-revenue current-author-stats) author-payment) })
      )
    )
    
    ;; Increment license ID
    (var-set next-license-id (+ license-id u1))
    
    (ok license-id)
  )
)

(define-public (update-paper-price (paper-id uint) (new-price uint))
  (let
    (
      (paper (unwrap! (get-paper paper-id) err-not-found))
    )
    
    ;; Only author can update price
    (asserts! (is-eq tx-sender (get author paper)) err-unauthorized)
    (asserts! (> new-price u0) err-invalid-price)
    
    ;; Update paper
    (map-set research-papers
      { paper-id: paper-id }
      (merge paper { price: new-price })
    )
    
    (ok true)
  )
)

(define-public (deactivate-paper (paper-id uint))
  (let
    (
      (paper (unwrap! (get-paper paper-id) err-not-found))
    )
    
    ;; Only author can deactivate
    (asserts! (is-eq tx-sender (get author paper)) err-unauthorized)
    
    ;; Deactivate paper
    (map-set research-papers
      { paper-id: paper-id }
      (merge paper { is-active: false })
    )
    
    (ok true)
  )
)

(define-public (add-citation (citing-paper-id uint) (cited-paper-id uint))
  (let
    (
      (citing-paper (unwrap! (get-paper citing-paper-id) err-not-found))
      (cited-paper (unwrap! (get-paper cited-paper-id) err-not-found))
      (cited-author (get author cited-paper))
    )
    
    ;; Only author of citing paper can add citation
    (asserts! (is-eq tx-sender (get author citing-paper)) err-unauthorized)
    (asserts! (not (is-eq citing-paper-id cited-paper-id)) err-invalid-input)
    
    ;; Update citation count
    (match (map-get? paper-citations { citing-paper-id: citing-paper-id, cited-paper-id: cited-paper-id })
      existing-citation
        (map-set paper-citations
          { citing-paper-id: citing-paper-id, cited-paper-id: cited-paper-id }
          { citation-count: (+ (get citation-count existing-citation) u1) }
        )
      (map-set paper-citations
        { citing-paper-id: citing-paper-id, cited-paper-id: cited-paper-id }
        { citation-count: u1 }
      )
    )
    
    ;; Update cited author stats
    (let
      (
        (cited-author-stats (get-author-stats cited-author))
      )
      (map-set author-stats
        { author: cited-author }
        (merge cited-author-stats { total-citations: (+ (get total-citations cited-author-stats) u1) })
      )
    )
    
    (ok true)
  )
)

(define-public (submit-review 
  (paper-id uint)
  (rating uint)
  (review-text (string-ascii 512))
  (current-time uint))
  
  (let
    (
      (paper (unwrap! (get-paper paper-id) err-not-found))
    )
    
    ;; Validate rating (1-5)
    (asserts! (and (>= rating u1) (<= rating u5)) err-invalid-input)
    
    ;; Check if user has valid license
    (asserts! (unwrap! (has-valid-license tx-sender paper-id current-time) err-unauthorized) err-unauthorized)
    
    ;; Add review
    (map-set paper-reviews
      { paper-id: paper-id, reviewer: tx-sender }
      {
        rating: rating,
        review-text: review-text,
        reviewed-at: current-time
      }
    )
    
    (ok true)
  )
)

;; Admin functions

(define-public (set-platform-fee (new-fee uint))
  (begin
    (asserts! (is-eq tx-sender contract-owner) err-owner-only)
    (asserts! (<= new-fee u20) err-invalid-input) ;; Max 20% fee
    (var-set platform-fee-percentage new-fee)
    (ok true)
  )
)